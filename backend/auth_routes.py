"""FastAPI authentication router with Python Email OTP (/register, /send-otp, /verify-otp, /resend-otp, /me, /logout)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth_db import User, get_auth_db
from auth_security import (
    AuthenticatedSession,
    clear_auth_cookies,
    create_access_token,
    get_authenticated_session,
    hash_password,
    login_rate_limiter,
    normalize_email,
    register_rate_limiter,
    require_roles,
    revoke_token_jti,
    set_auth_cookies,
    validate_password_strength,
)
from config import OTP_COOKIE_NAME
from email_service import get_smtp_diagnostics
from otp_service import (
    clear_otp_session_cookie,
    create_and_send_otp_challenge,
    resend_otp_challenge,
    verify_otp_challenge,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])

_OTP_USER_PASSWORD_SENTINEL = "!python-email-otp-managed!"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str | None = Field(default=None, min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_optional_password(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_password_strength(value)


class SendOtpRequest(BaseModel):
    email: EmailStr


class VerifyOtpRequest(BaseModel):
    challenge_id: str = Field(..., min_length=8, max_length=128)
    otp: str = Field(..., min_length=6, max_length=12)

    @field_validator("otp")
    @classmethod
    def validate_otp_digits(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) != 6 or not cleaned.isdigit():
            raise ValueError("Verification code must be a 6-digit number.")
        return cleaned


class ResendOtpRequest(BaseModel):
    challenge_id: str = Field(..., min_length=8, max_length=128)


class OtpChallengeResponse(BaseModel):
    otp_required: Literal[True] = True
    challenge_id: str
    masked_email: str
    expires_in: int
    resend_cooldown: int
    message: str
    otp_session_token: str | None = None


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserProfileResponse


class LogoutResponse(BaseModel):
    logged_out: bool
    message: str


class SmtpDiagnosticsResponse(BaseModel):
    env_file_exists: bool
    smtp_host: str | None
    smtp_port: int | None
    smtp_host_configured: bool
    smtp_port_valid: bool
    smtp_username_configured: bool
    smtp_password_configured: bool
    smtp_from_email_configured: bool
    smtp_from_name_configured: bool
    starttls_enabled: bool
    ready: bool
    missing_fields: list[str]
    configuration_issue: str | None


def _client_ip(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


@router.post(
    "/register",
    response_model=OtpChallengeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create pending analyst user and send 6-digit email verification OTP",
)
def register_user(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_auth_db),
) -> OtpChallengeResponse:
    client_ip = _client_ip(request)
    register_key = f"reg:{client_ip}"
    register_rate_limiter.check(register_key)

    normalized_email = normalize_email(str(payload.email))
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None and existing.is_active:
        register_rate_limiter.record_failure(register_key)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email address already exists. Please sign in.",
        )

    password_digest = (
        hash_password(payload.password)
        if payload.password is not None
        else _OTP_USER_PASSWORD_SENTINEL
    )

    if existing is not None and not existing.is_active:
        # Pending user from an incomplete signup: update name and re-issue OTP
        existing.full_name = payload.full_name
        existing.password_hash = password_digest
        user = existing
    else:
        user = User(
            full_name=payload.full_name,
            email=normalized_email,
            password_hash=password_digest,
            role="analyst",
            is_active=False,
        )
        db.add(user)

    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc

    result = create_and_send_otp_challenge(
        db=db,
        user=user,
        request=request,
        response=response,
        client_ip=client_ip,
    )
    return OtpChallengeResponse(
        challenge_id=result.challenge_id,
        masked_email=result.masked_email,
        expires_in=result.expires_in,
        resend_cooldown=result.resend_cooldown,
        message=result.message,
        otp_session_token=result.otp_session_token,
    )


@router.post(
    "/send-otp",
    response_model=OtpChallengeResponse,
    summary="Send a 6-digit login OTP to an existing active user's registered email",
)
def send_login_otp(
    payload: SendOtpRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_auth_db),
) -> OtpChallengeResponse:
    client_ip = _client_ip(request)
    normalized_email = normalize_email(str(payload.email))
    ip_key = f"ip:{client_ip}"
    account_key = f"acct:{client_ip}:{normalized_email}"

    login_rate_limiter.check(ip_key)
    login_rate_limiter.check(account_key)

    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not user.is_active:
        login_rate_limiter.record_failure(ip_key)
        login_rate_limiter.record_failure(account_key)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No active account found for this email. Please register first.",
        )

    login_rate_limiter.clear(account_key)
    result = create_and_send_otp_challenge(
        db=db,
        user=user,
        request=request,
        response=response,
        client_ip=client_ip,
    )
    return OtpChallengeResponse(
        challenge_id=result.challenge_id,
        masked_email=result.masked_email,
        expires_in=result.expires_in,
        resend_cooldown=result.resend_cooldown,
        message=result.message,
        otp_session_token=result.otp_session_token,
    )


@router.post(
    "/verify-otp",
    response_model=AuthTokenResponse,
    summary="Verify 6-digit OTP, activate pending account if needed, and issue JWT session",
)
def verify_otp(
    payload: VerifyOtpRequest,
    request: Request,
    response: Response,
    otp_session: str | None = Cookie(default=None, alias=OTP_COOKIE_NAME),
    x_otp_session: str | None = Header(default=None, alias="X-OTP-Session"),
    db: Session = Depends(get_auth_db),
) -> AuthTokenResponse:
    client_ip = _client_ip(request)
    user = verify_otp_challenge(
        db=db,
        challenge_id=payload.challenge_id,
        candidate_otp=payload.otp,
        otp_session_cookie=otp_session or x_otp_session,
        client_ip=client_ip,
    )

    clear_otp_session_cookie(response, request)
    issued = create_access_token(user)
    set_auth_cookies(response, request, issued.access_token, issued.expires_in)

    return AuthTokenResponse(
        access_token=issued.access_token,
        expires_in=issued.expires_in,
        user=UserProfileResponse.model_validate(user),
    )


@router.post(
    "/resend-otp",
    response_model=OtpChallengeResponse,
    summary="Enforce 60-second cooldown, invalidate previous OTP, and send a new 6-digit code",
)
def resend_otp(
    payload: ResendOtpRequest,
    request: Request,
    response: Response,
    otp_session: str | None = Cookie(default=None, alias=OTP_COOKIE_NAME),
    x_otp_session: str | None = Header(default=None, alias="X-OTP-Session"),
    db: Session = Depends(get_auth_db),
) -> OtpChallengeResponse:
    client_ip = _client_ip(request)
    result = resend_otp_challenge(
        db=db,
        challenge_id=payload.challenge_id,
        otp_session_cookie=otp_session or x_otp_session,
        request=request,
        response=response,
        client_ip=client_ip,
    )
    return OtpChallengeResponse(
        challenge_id=result.challenge_id,
        masked_email=result.masked_email,
        expires_in=result.expires_in,
        resend_cooldown=result.resend_cooldown,
        message=result.message,
        otp_session_token=result.otp_session_token,
    )


@router.get(
    "/smtp-status",
    response_model=SmtpDiagnosticsResponse,
    summary="Return non-sensitive SMTP configuration readiness without exposing credentials",
)
def read_smtp_status() -> SmtpDiagnosticsResponse:
    return SmtpDiagnosticsResponse(**get_smtp_diagnostics())


@router.get(
    "/me",
    response_model=UserProfileResponse,
    summary="Return the authenticated user's profile",
)
def read_current_user(
    session: AuthenticatedSession = Depends(require_roles("analyst", "admin")),
) -> UserProfileResponse:
    return UserProfileResponse.model_validate(session.user)


@router.post(
    "/logout",
    response_model=LogoutResponse,
    summary="Invalidate the current access token and clear auth cookies",
)
def logout_user(
    request: Request,
    response: Response,
    session: AuthenticatedSession = Depends(get_authenticated_session),
    db: Session = Depends(get_auth_db),
) -> LogoutResponse:
    revoke_token_jti(db, session.token_payload)
    clear_auth_cookies(response, request)
    return LogoutResponse(
        logged_out=True,
        message="Successfully logged out and invalidated current session.",
    )
