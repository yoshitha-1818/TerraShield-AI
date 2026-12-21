"""Python smtplib + EmailMessage delivery service for TerraShield AI Email OTP."""
from __future__ import annotations

from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import formataddr
import html
import logging
import os
import smtplib
import ssl

from typing import Any

from dotenv import dotenv_values, load_dotenv

import config

logger = logging.getLogger("terrashield.email")


class EmailDeliveryError(RuntimeError):
    """Raised when SMTP configuration is missing or email delivery fails."""


@dataclass(frozen=True)
class SmtpSettings:
    host: str
    port: int
    username: str
    password: str
    from_email: str
    from_name: str
    use_tls: bool
    use_ssl: bool
    timeout_seconds: int


def _resolve_env_value(dotenv_map: dict[str, str | None], key: str, default: str = "") -> str:
    env_val = os.getenv(key)
    if env_val is not None and env_val.strip() != "":
        return env_val.strip()
    file_val = dotenv_map.get(key)
    if file_val is not None and file_val.strip() != "":
        return file_val.strip()
    return default


_PLACEHOLDER_MARKERS = {
    "your-email@example.com",
    "your-gmail@gmail.com",
    "your-app-password",
    "your-16-char-google-app-password",
}


def _read_raw_smtp_fields() -> tuple[
    Path,
    dict[str, str | None],
    str,
    str,
    str,
    str,
    str,
    str,
    bool,
    bool,
    int,
]:
    env_path = getattr(config, "ENV_FILE_PATH", config.BACKEND_DIR / ".env")
    if env_path.exists():
        load_dotenv(env_path, override=False)
    dotenv_map = dotenv_values(env_path) if env_path.exists() else {}

    host = _resolve_env_value(dotenv_map, "SMTP_HOST", config.SMTP_HOST)
    port_raw = _resolve_env_value(dotenv_map, "SMTP_PORT", str(config.SMTP_PORT))
    username = _resolve_env_value(dotenv_map, "SMTP_USERNAME", config.SMTP_USERNAME)
    password = os.getenv("SMTP_PASSWORD")
    if password is None or password.strip() == "":
        password = dotenv_map.get("SMTP_PASSWORD") or config.SMTP_PASSWORD
    password = password.strip("\r\n")
    from_email = _resolve_env_value(dotenv_map, "SMTP_FROM_EMAIL", config.SMTP_FROM_EMAIL)
    from_name = _resolve_env_value(dotenv_map, "SMTP_FROM_NAME", config.SMTP_FROM_NAME) or "TerraShield AI"
    use_tls = _resolve_env_value(dotenv_map, "SMTP_USE_TLS", str(config.SMTP_USE_TLS)).lower() in {
        "1",
        "true",
        "yes",
    }
    use_ssl = _resolve_env_value(dotenv_map, "SMTP_USE_SSL", str(config.SMTP_USE_SSL)).lower() in {
        "1",
        "true",
        "yes",
    }
    timeout_raw = _resolve_env_value(dotenv_map, "SMTP_TIMEOUT_SECONDS", str(config.SMTP_TIMEOUT_SECONDS))
    try:
        timeout_seconds = max(3, min(int(timeout_raw), 30))
    except ValueError:
        timeout_seconds = 15

    return (
        env_path,
        dotenv_map,
        host,
        port_raw,
        username,
        password,
        from_email,
        from_name,
        use_tls,
        use_ssl,
        timeout_seconds,
    )


def get_smtp_diagnostics() -> dict[str, Any]:
    """Report non-sensitive SMTP readiness status without revealing credentials or values."""
    (
        env_path,
        _dotenv_map,
        host,
        port_raw,
        username,
        password,
        from_email,
        from_name,
        use_tls,
        use_ssl,
        _timeout_seconds,
    ) = _read_raw_smtp_fields()

    try:
        port_num = int(port_raw)
        port_valid = 1 <= port_num <= 65535
    except ValueError:
        port_num = None
        port_valid = False

    user_ok = bool(username) and username.lower() not in _PLACEHOLDER_MARKERS
    pass_ok = bool(password.strip()) and password.strip().lower() not in _PLACEHOLDER_MARKERS
    from_ok = bool(from_email) and from_email.lower() not in _PLACEHOLDER_MARKERS

    missing_fields: list[str] = []
    if not host:
        missing_fields.append("SMTP_HOST")
    if not port_valid:
        missing_fields.append("SMTP_PORT")
    if not user_ok:
        missing_fields.append("SMTP_USERNAME")
    if not pass_ok:
        missing_fields.append("SMTP_PASSWORD")
    if not from_ok:
        missing_fields.append("SMTP_FROM_EMAIL")

    issue: str | None = None
    if missing_fields:
        issue = f"Missing or placeholder SMTP setting(s): {', '.join(missing_fields)}."
    elif host.lower() == "smtp.gmail.com" and len(password.replace(" ", "")) != 16:
        issue = (
            "SMTP_PASSWORD length does not match a 16-character Google App Password. "
            "Verify you entered a Google App Password (16 characters) rather than an API key or normal password."
        )

    return {
        "env_file_exists": env_path.exists(),
        "smtp_host": host or None,
        "smtp_port": port_num,
        "smtp_host_configured": bool(host),
        "smtp_port_valid": port_valid,
        "smtp_username_configured": user_ok,
        "smtp_password_configured": pass_ok,
        "smtp_from_email_configured": from_ok,
        "smtp_from_name_configured": bool(from_name),
        "starttls_enabled": use_tls and not use_ssl,
        "ready": len(missing_fields) == 0,
        "missing_fields": missing_fields,
        "configuration_issue": issue,
    }


def get_smtp_settings() -> SmtpSettings:
    """Resolve and validate SMTP settings dynamically from environment variables and backend/.env."""
    (
        _env_path,
        _dotenv_map,
        host,
        port_raw,
        username,
        password,
        from_email,
        from_name,
        use_tls,
        use_ssl,
        timeout_seconds,
    ) = _read_raw_smtp_fields()

    try:
        port = int(port_raw)
        if not (1 <= port <= 65535):
            raise ValueError("Out of range")
    except ValueError as exc:
        raise EmailDeliveryError("Invalid SMTP_PORT configuration in backend/.env.") from exc

    missing: list[str] = []
    if not host:
        missing.append("SMTP_HOST")
    if not username or username.lower() in _PLACEHOLDER_MARKERS:
        missing.append("SMTP_USERNAME")
    if not password.strip() or password.strip().lower() in _PLACEHOLDER_MARKERS:
        missing.append("SMTP_PASSWORD")

    effective_from = from_email or username
    if not effective_from or effective_from.lower() in _PLACEHOLDER_MARKERS:
        missing.append("SMTP_FROM_EMAIL")

    if missing:
        raise EmailDeliveryError(
            f"Email verification service is not configured. Set {', '.join(missing)} in backend/.env."
        )

    return SmtpSettings(
        host=host,
        port=port,
        username=username,
        password=password,
        from_email=effective_from,
        from_name=from_name,
        use_tls=use_tls,
        use_ssl=use_ssl,
        timeout_seconds=timeout_seconds,
    )


def render_otp_email(otp_code: str, expires_minutes: int = 5) -> tuple[str, str]:
    """Build plain-text and HTML TerraShield AI verification email bodies without logging OTPs."""
    safe_code = html.escape(otp_code)

    text_body = (
        "TerraShield AI Email Verification\n\n"
        "Hello,\n\n"
        "Your six-digit verification code is:\n\n"
        f"{otp_code}\n\n"
        f"This code expires in {expires_minutes} minutes.\n\n"
        "Do not share this code with anyone.\n\n"
        "TerraShield AI Security Team.\n"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TerraShield AI Email Verification</title>
</head>
<body style="margin:0;padding:0;background-color:#F6F8F7;font-family:'Segoe UI',Inter,Arial,sans-serif;color:#263A36;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F6F8F7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #DFE7E3;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#174A73 0%,#2563A6 52%,#35A879 100%);"></td>
          </tr>
          <tr>
            <td style="padding:26px 32px 16px 32px;border-bottom:1px solid #E9EEEC;">
              <div style="font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#174A73;">
                Terra<span style="color:#276749;">Shield</span>
                <span style="display:inline-block;margin-left:4px;padding:1px 6px;border-radius:4px;background-color:#EAF4FC;border:1px solid #69AEE8;color:#2563A6;font-size:11px;font-weight:700;">AI</span>
              </div>
              <div style="margin-top:4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#718078;">
                TerraShield AI Email Verification
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 24px 32px;">
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#263A36;">
                Hello,
              </p>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#263A36;">
                Your six-digit verification code is:
              </p>
              <div style="margin:18px 0;padding:20px 16px;border-radius:12px;background:linear-gradient(135deg,#F3F8FD 0%,#F2F8F3 100%);border:1.5px solid #69AEE8;text-align:center;">
                <div style="font-family:'Cascadia Mono','Consolas',monospace;font-size:34px;font-weight:800;letter-spacing:0.24em;color:#174A73;">
                  {safe_code}
                </div>
              </div>
              <div style="margin:0 0 14px 0;padding:12px 14px;border-radius:10px;background-color:#E8F4EC;border:1px solid #8BBFA5;font-size:13px;color:#276749;">
                This code expires in {expires_minutes} minutes.
              </div>
              <div style="margin:0 0 18px 0;padding:12px 14px;border-radius:10px;background-color:#FDF6E2;border:1px solid #E8B84B;font-size:12px;line-height:1.55;color:#7C580B;">
                Do not share this code with anyone.
              </div>
              <p style="margin:0;font-size:13px;font-weight:600;color:#174A73;">
                TerraShield AI Security Team.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    return text_body, html_body


def send_otp_email(*, to_email: str, otp_code: str, expires_seconds: int = 300) -> None:
    """Send a dynamic 6-digit OTP email via Gmail SMTP with STARTTLS. Never logs OTPs or passwords."""
    settings = get_smtp_settings()
    expires_minutes = max(1, round(expires_seconds / 60))
    text_body, html_body = render_otp_email(otp_code=otp_code, expires_minutes=expires_minutes)

    msg = EmailMessage()
    msg["Subject"] = "TerraShield AI — Your Login Verification Code"
    msg["From"] = formataddr((settings.from_name, settings.from_email))
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    ssl_context = ssl.create_default_context()
    try:
        if settings.use_ssl or settings.port == 465:
            with smtplib.SMTP_SSL(
                settings.host,
                settings.port,
                timeout=settings.timeout_seconds,
                context=ssl_context,
            ) as server:
                if settings.username and settings.password:
                    server.login(settings.username, settings.password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(
                settings.host,
                settings.port,
                timeout=settings.timeout_seconds,
            ) as server:
                server.ehlo()
                if settings.use_tls:
                    if not server.has_extn("starttls"):
                        raise EmailDeliveryError(
                            f"SMTP server {settings.host}:{settings.port} does not support STARTTLS."
                        )
                    server.starttls(context=ssl_context)
                    server.ehlo()
                if settings.username and settings.password:
                    server.login(settings.username, settings.password)
                server.send_message(msg)
    except EmailDeliveryError:
        raise
    except (smtplib.SMTPAuthenticationError, smtplib.SMTPServerDisconnected) as exc:
        logger.warning(
            "SMTP authentication or connection rejected by %s:%s (%s)",
            settings.host,
            settings.port,
            type(exc).__name__,
        )
        raise EmailDeliveryError(
            "Gmail SMTP authentication failed or closed the connection. Verify SMTP_USERNAME is your full Gmail address and SMTP_PASSWORD in backend/.env is a valid 16-character Google App Password."
        ) from exc
    except (smtplib.SMTPException, OSError, ssl.SSLError) as exc:
        logger.warning(
            "SMTP email delivery failed via %s:%s (%s)",
            settings.host,
            settings.port,
            type(exc).__name__,
        )
        raise EmailDeliveryError(
            f"Unable to deliver verification email via {settings.host}:{settings.port} ({type(exc).__name__})."
        ) from exc
