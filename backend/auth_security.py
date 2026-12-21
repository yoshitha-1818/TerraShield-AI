"""Argon2id password hashing, HS256 JWT tokens, CSRF verification, and login rate limiting."""
from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hmac
import re
import secrets
import threading
import time
from typing import Any
import uuid

from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerifyMismatchError, VerificationError
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
import jwt
from jwt import InvalidTokenError
from sqlalchemy import delete
from sqlalchemy.orm import Session

from auth_db import RevokedToken, User, get_auth_db, utc_now
from config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    AUTH_COOKIE_NAME,
    COOKIE_SAMESITE,
    COOKIE_SECURE,
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    JWT_ALGORITHM,
    JWT_SECRET_KEY,
    LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
    LOGIN_RATE_LIMIT_WINDOW_SECONDS,
    OTP_COOKIE_NAME,
)

# Explicit Argon2id parameters matching OWASP recommendations
_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=2,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

# Dummy Argon2id digest evaluated when an email does not exist so timing matches real lookups
_DUMMY_ARGON2_HASH = _password_hasher.hash(secrets.token_urlsafe(32))

_UPPER_RE = re.compile(r"[A-Z]")
_LOWER_RE = re.compile(r"[a-z]")
_DIGIT_RE = re.compile(r"\d")
_SPECIAL_RE = re.compile(r"[^A-Za-z0-9\s]")


def normalize_email(email: str) -> str:
    return email.strip().lower()


def validate_password_strength(password: str) -> str:
    """Enforce strong password rules before Argon2id hashing."""
    if len(password) < 8 or len(password) > 128:
        raise ValueError("Password must be between 8 and 128 characters long.")
    if not _UPPER_RE.search(password):
        raise ValueError("Password must include at least one uppercase letter.")
    if not _LOWER_RE.search(password):
        raise ValueError("Password must include at least one lowercase letter.")
    if not _DIGIT_RE.search(password):
        raise ValueError("Password must include at least one number.")
    if not _SPECIAL_RE.search(password):
        raise ValueError("Password must include at least one special character.")
    return password


def hash_password(plain_password: str) -> str:
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, stored_hash: str) -> bool:
    try:
        return _password_hasher.verify(stored_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def verify_password_constant_time(plain_password: str, user: User | None) -> bool:
    """Run Argon2id verification even if no user exists to prevent timing enumeration."""
    target_hash = user.password_hash if user is not None else _DUMMY_ARGON2_HASH
    matched = verify_password(plain_password, target_hash)
    return bool(user is not None and matched)


@dataclass(frozen=True)
class IssuedToken:
    access_token: str
    jti: str
    expires_in: int
    expires_at: datetime


def create_access_token(user: User) -> IssuedToken:
    now = utc_now()
    expires_delta = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    expires_at = now + expires_delta
    jti = uuid.uuid4().hex
    payload = {
        "sub": user.id,
        "jti": jti,
        "role": user.role,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    encoded = jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)
    return IssuedToken(
        access_token=encoded,
        jti=jti,
        expires_in=int(expires_delta.total_seconds()),
        expires_at=expires_at,
    )


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "jti", "exp", "iat"]},
        )
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if payload.get("type") != "access" or not payload.get("sub") or not payload.get("jti"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return payload


def extract_bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return parts[1].strip()


def should_use_secure_cookie(request: Request) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "").lower()
    return COOKIE_SECURE or request.url.scheme == "https" or forwarded_proto == "https"


def set_auth_cookies(response: Any, request: Request, access_token: str, expires_in: int) -> str:
    """Attach HttpOnly JWT cookie + readable CSRF token cookie for double-submit protection."""
    secure_flag = should_use_secure_cookie(request)
    csrf_token = secrets.token_urlsafe(32)
    samesite_val = COOKIE_SAMESITE if COOKIE_SAMESITE in {"lax", "strict", "none"} else "lax"

    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=access_token,
        max_age=expires_in,
        httponly=True,
        secure=secure_flag,
        samesite=samesite_val,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=expires_in,
        httponly=False,
        secure=secure_flag,
        samesite=samesite_val,
        path="/",
    )
    return csrf_token


def clear_auth_cookies(response: Any, request: Request) -> None:
    secure_flag = should_use_secure_cookie(request)
    samesite_val = COOKIE_SAMESITE if COOKIE_SAMESITE in {"lax", "strict", "none"} else "lax"
    for cookie_name in (AUTH_COOKIE_NAME, CSRF_COOKIE_NAME, OTP_COOKIE_NAME):
        response.delete_cookie(
            key=cookie_name,
            path="/",
            secure=secure_flag,
            samesite=samesite_val,
        )


def verify_csrf_for_cookie_auth(
    request: Request,
    csrf_cookie: str | None,
    csrf_header: str | None,
) -> None:
    """Enforce CSRF double-submit check on unsafe methods authenticated via browser cookies."""
    if request.method.upper() in {"GET", "HEAD", "OPTIONS"}:
        return
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"CSRF verification failed. Include a valid {CSRF_HEADER_NAME} header.",
        )


@dataclass(frozen=True)
class AuthenticatedSession:
    user: User
    token_payload: dict[str, Any]
    auth_source: str


def get_authenticated_session(
    request: Request,
    authorization: str | None = Header(default=None),
    x_csrf_token: str | None = Header(default=None),
    auth_cookie: str | None = Cookie(default=None, alias=AUTH_COOKIE_NAME),
    csrf_cookie: str | None = Cookie(default=None, alias=CSRF_COOKIE_NAME),
    db: Session = Depends(get_auth_db),
) -> AuthenticatedSession:
    """Resolve and validate the current authenticated user from Bearer header or HttpOnly cookie."""
    bearer_token = extract_bearer_token(authorization)
    if bearer_token:
        raw_token = bearer_token
        auth_source = "bearer"
    elif auth_cookie:
        verify_csrf_for_cookie_auth(request, csrf_cookie, x_csrf_token)
        raw_token = auth_cookie
        auth_source = "cookie"
    else:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(raw_token)
    jti = str(payload["jti"])
    user_id = str(payload["sub"])

    revoked = db.get(RevokedToken, jti)
    if revoked is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been logged out or revoked.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is unavailable or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if str(payload.get("role", "")) != user.role:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session permissions have changed. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AuthenticatedSession(user=user, token_payload=payload, auth_source=auth_source)


def require_roles(*allowed_roles: str):
    """FastAPI dependency enforcing server-side role verification."""
    allowed = set(allowed_roles)

    def _checker(
        session: AuthenticatedSession = Depends(get_authenticated_session),
    ) -> AuthenticatedSession:
        if session.user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource.",
            )
        return session

    return _checker


def revoke_token_jti(db: Session, payload: dict[str, Any]) -> None:
    """Persist token JTI in revoked_tokens and prune already-expired entries."""
    now = utc_now()
    db.execute(delete(RevokedToken).where(RevokedToken.expires_at < now))

    jti = str(payload["jti"])
    user_id = str(payload["sub"])
    exp_ts = int(payload["exp"])
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)

    if db.get(RevokedToken, jti) is None:
        db.add(
            RevokedToken(
                jti=jti,
                user_id=user_id,
                expires_at=expires_at,
                revoked_at=now,
            )
        )
    db.commit()


class SlidingWindowRateLimiter:
    """Thread-safe in-memory rate limiter for authentication attempts."""

    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, bucket: deque[float], now: float) -> None:
        cutoff = now - self.window_seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()

    def check(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets[key]
            self._prune(bucket, now)
            if len(bucket) >= self.max_attempts:
                retry_after = max(1, int(bucket[0] + self.window_seconds - now))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many authentication attempts. Please wait before trying again.",
                    headers={"Retry-After": str(retry_after)},
                )

    def record_failure(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets[key]
            self._prune(bucket, now)
            bucket.append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._buckets.pop(key, None)


login_rate_limiter = SlidingWindowRateLimiter(
    max_attempts=LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
    window_seconds=LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)
register_rate_limiter = SlidingWindowRateLimiter(
    max_attempts=max(10, LOGIN_RATE_LIMIT_MAX_ATTEMPTS * 2),
    window_seconds=LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)
otp_verify_rate_limiter = SlidingWindowRateLimiter(
    max_attempts=max(10, LOGIN_RATE_LIMIT_MAX_ATTEMPTS * 2),
    window_seconds=LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)
otp_resend_rate_limiter = SlidingWindowRateLimiter(
    max_attempts=max(6, LOGIN_RATE_LIMIT_MAX_ATTEMPTS),
    window_seconds=LOGIN_RATE_LIMIT_WINDOW_SECONDS,
)
