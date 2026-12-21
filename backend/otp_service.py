"""Dedicated cryptographic OTP generation, HMAC hashing, challenge persistence, and lifecycle service."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import math
import secrets
from typing import Any
import uuid

from fastapi import HTTPException, Request, status
import jwt
from jwt import InvalidTokenError
from sqlalchemy import update
from sqlalchemy.orm import Session

from auth_db import OtpChallenge, User, utc_now
from auth_security import (
    normalize_email,
    otp_resend_rate_limiter,
    otp_verify_rate_limiter,
    should_use_secure_cookie,
)
from config import (
    COOKIE_SAMESITE,
    JWT_ALGORITHM,
    JWT_SECRET_KEY,
    OTP_COOKIE_NAME,
    OTP_EXPIRE_SECONDS,
    OTP_LENGTH,
    OTP_MAX_ATTEMPTS,
    OTP_RESEND_COOLDOWN_SECONDS,
    OTP_SESSION_MAX_AGE_SECONDS,
)
from email_service import EmailDeliveryError, send_otp_email


def ensure_utc(dt: datetime) -> datetime:
    """Normalize SQLite-returned datetimes to timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def mask_email(email: str) -> str:
    normalized = normalize_email(email)
    if "@" not in normalized:
        return "***"
    local, domain = normalized.split("@", 1)
    if len(local) <= 1:
        masked_local = "*"
    elif len(local) == 2:
        masked_local = f"{local[0]}*"
    else:
        masked_local = f"{local[:2]}{'*' * min(6, len(local) - 2)}"
    return f"{masked_local}@{domain}"


def generate_otp() -> str:
    """Generate a cryptographically secure 6-digit OTP using Python's secrets module."""
    return f"{secrets.randbelow(10 ** OTP_LENGTH):0{OTP_LENGTH}d}"


def hash_otp(challenge_id: str, user_id: str, email: str, salt: str, otp: str) -> str:
    """Compute a keyed HMAC-SHA256 digest of the OTP; never store plaintext OTPs."""
    message = f"{challenge_id}:{user_id}:{normalize_email(email)}:{salt}:{otp}".encode("utf-8")
    return hmac.new(JWT_SECRET_KEY.encode("utf-8"), message, hashlib.sha256).hexdigest()


def verify_otp_hash(
    challenge_id: str,
    user_id: str,
    email: str,
    salt: str,
    expected_hash: str,
    candidate_otp: str,
) -> bool:
    """Compare OTP digests in constant time using hmac.compare_digest."""
    computed = hash_otp(challenge_id, user_id, email, salt, candidate_otp)
    return hmac.compare_digest(computed, expected_hash)


def create_otp_session_token(user_id: str, challenge_id: str, session_nonce: str) -> str:
    """Create a pending OTP session binding JWT (never valid as an access token)."""
    now = utc_now()
    expires_at = now + timedelta(seconds=OTP_SESSION_MAX_AGE_SECONDS)
    payload = {
        "sub": user_id,
        "cid": challenge_id,
        "nonce": session_nonce,
        "type": "otp_challenge",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_otp_session_token(token: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "cid", "nonce", "type", "exp", "iat"]},
        )
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification session expired or invalid. Please request a new code.",
        ) from exc

    if (
        payload.get("type") != "otp_challenge"
        or not payload.get("sub")
        or not payload.get("cid")
        or not payload.get("nonce")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed verification session.",
        )
    return payload


def set_otp_session_cookie(response: Any, request: Request, otp_token: str) -> None:
    secure_flag = should_use_secure_cookie(request)
    samesite_val = COOKIE_SAMESITE if COOKIE_SAMESITE in {"lax", "strict", "none"} else "lax"
    response.set_cookie(
        key=OTP_COOKIE_NAME,
        value=otp_token,
        max_age=OTP_SESSION_MAX_AGE_SECONDS,
        httponly=True,
        secure=secure_flag,
        samesite=samesite_val,
        path="/",
    )


def clear_otp_session_cookie(response: Any, request: Request) -> None:
    secure_flag = should_use_secure_cookie(request)
    samesite_val = COOKIE_SAMESITE if COOKIE_SAMESITE in {"lax", "strict", "none"} else "lax"
    response.delete_cookie(
        key=OTP_COOKIE_NAME,
        path="/",
        secure=secure_flag,
        samesite=samesite_val,
    )


@dataclass(frozen=True)
class OtpChallengeResult:
    challenge_id: str
    masked_email: str
    expires_in: int
    resend_cooldown: int
    message: str
    otp_session_token: str


def create_and_send_otp_challenge(
    db: Session,
    user: User,
    request: Request,
    response: Any,
    client_ip: str,
) -> OtpChallengeResult:
    """Invalidate older pending OTPs for user, persist hashed OTP, and send via SMTP."""
    now = utc_now()
    db.execute(
        update(OtpChallenge)
        .where(
            OtpChallenge.user_id == user.id,
            OtpChallenge.consumed_at.is_(None),
            OtpChallenge.invalidated_at.is_(None),
        )
        .values(invalidated_at=now)
    )

    challenge_id = uuid.uuid4().hex
    session_nonce = secrets.token_urlsafe(32)
    otp_salt = secrets.token_hex(16)
    otp_code = generate_otp()
    otp_hash = hash_otp(challenge_id, user.id, user.email, otp_salt, otp_code)

    challenge = OtpChallenge(
        id=challenge_id,
        user_id=user.id,
        email=user.email,
        session_nonce=session_nonce,
        otp_salt=otp_salt,
        otp_hash=otp_hash,
        attempts=0,
        max_attempts=OTP_MAX_ATTEMPTS,
        resend_count=0,
        created_at=now,
        last_sent_at=now,
        expires_at=now + timedelta(seconds=OTP_EXPIRE_SECONDS),
        client_ip=client_ip,
    )
    db.add(challenge)

    try:
        send_otp_email(
            to_email=user.email,
            otp_code=otp_code,
            expires_seconds=OTP_EXPIRE_SECONDS,
        )
    except EmailDeliveryError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    db.commit()
    otp_token = create_otp_session_token(user.id, challenge.id, challenge.session_nonce)
    set_otp_session_cookie(response, request, otp_token)

    return OtpChallengeResult(
        challenge_id=challenge.id,
        masked_email=mask_email(user.email),
        expires_in=OTP_EXPIRE_SECONDS,
        resend_cooldown=OTP_RESEND_COOLDOWN_SECONDS,
        message="A 6-digit verification code has been sent to your email address.",
        otp_session_token=otp_token,
    )


def _resolve_bound_challenge(
    db: Session,
    challenge_id: str,
    otp_session_cookie: str | None,
) -> OtpChallenge:
    if not otp_session_cookie:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification session is missing or expired. Please request a new code.",
        )

    token_payload = decode_otp_session_token(otp_session_cookie)
    if str(token_payload.get("cid", "")) != challenge_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification session does not match this challenge.",
        )

    challenge = db.get(OtpChallenge, challenge_id)
    if (
        challenge is None
        or challenge.user_id != str(token_payload.get("sub", ""))
        or not hmac.compare_digest(challenge.session_nonce, str(token_payload.get("nonce", "")))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Verification challenge is invalid. Please request a new code.",
        )
    return challenge


def verify_otp_challenge(
    db: Session,
    challenge_id: str,
    candidate_otp: str,
    otp_session_cookie: str | None,
    client_ip: str,
) -> User:
    """Validate OTP expiry, attempt limits, and hash; consume challenge and activate pending user."""
    ip_key = f"otp_ip:{client_ip}"
    challenge_key = f"otp_cid:{challenge_id}"

    otp_verify_rate_limiter.check(ip_key)
    otp_verify_rate_limiter.check(challenge_key)

    challenge = _resolve_bound_challenge(db, challenge_id, otp_session_cookie)
    if challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This verification code has already been used. Request a new code.",
        )

    if challenge.attempts >= challenge.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum verification attempts exceeded. Please request a new code.",
        )

    if challenge.invalidated_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This verification code has been invalidated. Request a new code.",
        )

    now = utc_now()
    if now > ensure_utc(challenge.expires_at):
        challenge.invalidated_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code.",
        )

    user = db.get(User, challenge.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable.",
        )

    challenge_email = challenge.email or user.email
    if not verify_otp_hash(
        challenge_id=challenge.id,
        user_id=challenge.user_id,
        email=challenge_email,
        salt=challenge.otp_salt,
        expected_hash=challenge.otp_hash,
        candidate_otp=candidate_otp,
    ):
        challenge.attempts += 1
        otp_verify_rate_limiter.record_failure(ip_key)
        otp_verify_rate_limiter.record_failure(challenge_key)
        if challenge.attempts >= challenge.max_attempts:
            challenge.invalidated_at = now
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Maximum verification attempts exceeded. Please request a new code.",
            )
        db.commit()
        remaining = challenge.max_attempts - challenge.attempts
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid verification code. {remaining} attempt(s) remaining.",
        )

    challenge.consumed_at = now
    challenge.invalidated_at = now
    if not user.is_active:
        user.is_active = True
    db.commit()
    db.refresh(user)
    otp_verify_rate_limiter.clear(challenge_key)
    return user


def resend_otp_challenge(
    db: Session,
    challenge_id: str,
    otp_session_cookie: str | None,
    request: Request,
    response: Any,
    client_ip: str,
) -> OtpChallengeResult:
    """Enforce 60-second cooldown, invalidate prior OTP, and issue a new challenge."""
    resend_key = f"resend:{client_ip}"
    otp_resend_rate_limiter.check(resend_key)

    challenge = _resolve_bound_challenge(db, challenge_id, otp_session_cookie)
    if challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This verification challenge has already been completed. Please sign in again.",
        )

    user = db.get(User, challenge.user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable.",
        )

    now = utc_now()
    elapsed = (now - ensure_utc(challenge.last_sent_at)).total_seconds()
    if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
        retry_after = max(1, math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsed))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {retry_after} seconds before requesting a new verification code.",
            headers={"Retry-After": str(retry_after)},
        )

    # Invalidate the previous challenge row and create a fresh one so old challenge_id + OTP cannot be reused
    challenge.invalidated_at = now
    new_challenge_id = uuid.uuid4().hex
    new_salt = secrets.token_hex(16)
    new_otp = generate_otp()
    new_hash = hash_otp(new_challenge_id, user.id, user.email, new_salt, new_otp)

    new_challenge = OtpChallenge(
        id=new_challenge_id,
        user_id=user.id,
        email=user.email,
        session_nonce=challenge.session_nonce,
        otp_salt=new_salt,
        otp_hash=new_hash,
        attempts=0,
        max_attempts=OTP_MAX_ATTEMPTS,
        resend_count=challenge.resend_count + 1,
        created_at=now,
        last_sent_at=now,
        expires_at=now + timedelta(seconds=OTP_EXPIRE_SECONDS),
        client_ip=client_ip,
    )
    db.add(new_challenge)

    try:
        send_otp_email(
            to_email=user.email,
            otp_code=new_otp,
            expires_seconds=OTP_EXPIRE_SECONDS,
        )
    except EmailDeliveryError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    db.commit()
    otp_resend_rate_limiter.record_failure(resend_key)
    otp_token = create_otp_session_token(user.id, new_challenge.id, new_challenge.session_nonce)
    set_otp_session_cookie(response, request, otp_token)

    return OtpChallengeResult(
        challenge_id=new_challenge.id,
        masked_email=mask_email(user.email),
        expires_in=OTP_EXPIRE_SECONDS,
        resend_cooldown=OTP_RESEND_COOLDOWN_SECONDS,
        message="A new 6-digit verification code has been sent to your email address.",
        otp_session_token=otp_token,
    )
