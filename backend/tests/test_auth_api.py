"""Comprehensive tests for TerraShield AI Python Email OTP authentication and JWT security."""
from __future__ import annotations

from datetime import timedelta
from email import message_from_string
import os
from pathlib import Path
import re
import smtplib
import sqlite3
import sys
import tempfile
import uuid

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select

if "TERRASHIELD_STORAGE_DIR" not in os.environ:
    os.environ["TERRASHIELD_STORAGE_DIR"] = tempfile.mkdtemp(prefix="terrashield_auth_test_")

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import auth_db  # noqa: E402
import auth_security  # noqa: E402
import main  # noqa: E402
import otp_service  # noqa: E402
from config import CSRF_COOKIE_NAME, CSRF_HEADER_NAME, OTP_COOKIE_NAME  # noqa: E402

_OTP_RE = re.compile(r"\b(\d{6})\b")


def _extract_otp_from_message(raw_msg: str) -> str:
    msg = message_from_string(raw_msg)
    text_part = ""
    if msg.is_multipart():
        for part in msg.walk():
            if part.get_content_type() == "text/plain":
                text_part = part.get_payload(decode=True).decode("utf-8", errors="replace")
                break
    else:
        text_part = msg.get_payload(decode=True).decode("utf-8", errors="replace")
    match = _OTP_RE.search(text_part)
    assert match is not None, "Expected 6-digit verification code in email body."
    return match.group(1)


@pytest.fixture()
def isolated_auth_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Isolate SQLite DB, rate limiters, and SMTP transport for deterministic Python OTP tests."""
    temp_db = tmp_path / "test_terrashield.db"
    seed_conn = sqlite3.connect(str(temp_db))
    seed_conn.execute("CREATE TABLE assessments (id TEXT PRIMARY KEY, event_name TEXT NOT NULL);")
    seed_conn.execute("INSERT INTO assessments (id, event_name) VALUES ('TS-EXISTING', 'Existing Scene');")
    seed_conn.commit()
    seed_conn.close()

    from sqlalchemy import create_engine, event
    from sqlalchemy.orm import sessionmaker

    test_engine = create_engine(
        f"sqlite:///{temp_db.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(test_engine, "connect")
    def _pragmas(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL;")
        cur.execute("PRAGMA foreign_keys=ON;")
        cur.close()

    TestSessionLocal = sessionmaker(
        bind=test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )

    monkeypatch.setattr(auth_db, "engine", test_engine)
    monkeypatch.setattr(auth_db, "SessionLocal", TestSessionLocal)
    auth_db.Base.metadata.create_all(bind=test_engine, checkfirst=True)

    auth_security.login_rate_limiter._buckets.clear()
    auth_security.register_rate_limiter._buckets.clear()
    auth_security.otp_verify_rate_limiter._buckets.clear()
    auth_security.otp_resend_rate_limiter._buckets.clear()

    sent_emails: list[dict[str, str]] = []
    smtp_state = {"fail": False}

    class FakeSMTP:
        def __init__(self, host: str, port: int, timeout: int = 15) -> None:
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb) -> None:
            return None

        def ehlo(self) -> None:
            return None

        def has_extn(self, name: str) -> bool:
            return name.lower() == "starttls"

        def starttls(self, context=None) -> None:
            return None

        def login(self, username: str, password: str) -> None:
            return None

        def send_message(self, msg) -> None:
            if smtp_state["fail"]:
                raise smtplib.SMTPException("Simulated SMTP outage")
            raw = msg.as_string()
            otp_code = _extract_otp_from_message(raw)
            sent_emails.append(
                {
                    "to": str(msg["To"]),
                    "subject": str(msg["Subject"]),
                    "raw": raw,
                    "otp": otp_code,
                }
            )

    monkeypatch.setenv("SMTP_HOST", "smtp.gmail.com")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USERNAME", "noreply@terrashield.test")
    monkeypatch.setenv("SMTP_PASSWORD", "test-app-password")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "noreply@terrashield.test")
    monkeypatch.setenv("SMTP_FROM_NAME", "TerraShield AI")
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)

    def _override_db():
        db = TestSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[auth_db.get_auth_db] = _override_db
    try:
        yield temp_db, TestSessionLocal, sent_emails, smtp_state
    finally:
        main.app.dependency_overrides.clear()
        test_engine.dispose()


def _register_and_verify(client: TestClient, sent_emails: list[dict[str, str]], email: str) -> dict:
    reg = client.post(
        "/api/auth/register",
        json={"full_name": "Terra Analyst", "email": email},
    )
    assert reg.status_code == 201, reg.text
    reg_data = reg.json()
    assert reg_data["otp_required"] is True
    assert OTP_COOKIE_NAME in client.cookies

    otp_code = sent_emails[-1]["otp"]
    ver = client.post(
        "/api/auth/verify-otp",
        json={"challenge_id": reg_data["challenge_id"], "otp": otp_code},
    )
    assert ver.status_code == 200, ver.text
    return ver.json()


def test_otp_generation_format():
    codes = {otp_service.generate_otp() for _ in range(25)}
    assert all(len(code) == 6 and code.isdigit() for code in codes)
    assert len(codes) > 1


def test_full_python_otp_register_login_and_logout_lifecycle(isolated_auth_env):
    temp_db, TestSessionLocal, sent_emails, _ = isolated_auth_env
    unique_email = f"analyst_{uuid.uuid4().hex[:8]}@example.org"

    with TestClient(main.app) as client:
        # 1. Unregistered login (/api/auth/send-otp) must fail without sending email
        unregistered = client.post("/api/auth/send-otp", json={"email": unique_email})
        assert unregistered.status_code == 401
        assert len(sent_emails) == 0

        # 2. Register creates a pending (is_active=False) user and sends dynamic 6-digit OTP email
        reg = client.post(
            "/api/auth/register",
            json={"full_name": "Terra Analyst", "email": unique_email},
        )
        assert reg.status_code == 201, reg.text
        reg_payload = reg.json()
        assert reg_payload["otp_required"] is True
        assert "access_token" not in reg_payload
        assert len(sent_emails) == 1
        assert "TerraShield AI Email Verification" in sent_emails[0]["raw"]
        assert "This code expires in 5 minutes." in sent_emails[0]["raw"]
        assert "TerraShield AI Security Team." in sent_emails[0]["raw"]

        # Account must remain inactive and unauthenticated until OTP verification
        assert client.get("/api/auth/me").status_code == 401
        reg_otp = sent_emails[-1]["otp"]
        with TestSessionLocal() as db:
            pending_user = db.scalar(select(auth_db.User).where(auth_db.User.email == unique_email))
            assert pending_user is not None
            assert pending_user.is_active is False

            chal = db.get(auth_db.OtpChallenge, reg_payload["challenge_id"])
            assert chal is not None
            assert chal.email == unique_email
            assert chal.otp_hash != reg_otp
            assert reg_otp not in chal.otp_hash

        # 3. Verify registration OTP -> activates account and issues JWT + cookies
        ver_reg = client.post(
            "/api/auth/verify-otp",
            json={"challenge_id": reg_payload["challenge_id"], "otp": reg_otp},
        )
        assert ver_reg.status_code == 200, ver_reg.text
        assert ver_reg.json()["user"]["email"] == unique_email
        assert ver_reg.json()["user"]["is_active"] is True

        # Existing assessments table stays intact
        raw_conn = sqlite3.connect(str(temp_db))
        rows = raw_conn.execute("SELECT id, event_name FROM assessments").fetchall()
        raw_conn.close()
        assert rows == [("TS-EXISTING", "Existing Scene")]

        # Logout before testing login flow
        csrf_val = client.cookies.get(CSRF_COOKIE_NAME)
        assert csrf_val
        assert client.post("/api/auth/logout", headers={CSRF_HEADER_NAME: csrf_val}).status_code == 200
        client.cookies.clear()

        # 4. Login (/api/auth/send-otp) for active user sends a fresh OTP
        send_res = client.post("/api/auth/send-otp", json={"email": unique_email})
        assert send_res.status_code == 200, send_res.text
        login_data = send_res.json()
        assert login_data["otp_required"] is True
        assert login_data["expires_in"] == 300
        assert login_data["resend_cooldown"] == 60
        assert len(sent_emails) == 2

        # Incorrect OTP rejected
        real_otp = sent_emails[-1]["otp"]
        wrong_otp = "000000" if real_otp != "000000" else "999999"
        bad_verify = client.post(
            "/api/auth/verify-otp",
            json={"challenge_id": login_data["challenge_id"], "otp": wrong_otp},
        )
        assert bad_verify.status_code == 401

        # Correct OTP authenticates and enables /api/auth/me via Bearer and Cookie
        good_verify = client.post(
            "/api/auth/verify-otp",
            json={"challenge_id": login_data["challenge_id"], "otp": real_otp},
        )
        assert good_verify.status_code == 200
        token = good_verify.json()["access_token"]
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 200
        assert client.get("/api/auth/me").status_code == 200

        # OTP reuse rejected
        reuse = client.post(
            "/api/auth/verify-otp",
            json={"challenge_id": login_data["challenge_id"], "otp": real_otp},
        )
        assert reuse.status_code == 401

        # Logout with CSRF revokes JTI and invalidates session
        assert client.post("/api/auth/logout").status_code == 403
        csrf_val = client.cookies.get(CSRF_COOKIE_NAME)
        assert csrf_val
        logout_res = client.post("/api/auth/logout", headers={CSRF_HEADER_NAME: csrf_val})
        assert logout_res.status_code == 200
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
        assert client.get("/api/auth/me").status_code == 401


def test_expired_otp_rejected_and_resend_cooldown(isolated_auth_env):
    _, TestSessionLocal, sent_emails, _ = isolated_auth_env
    email = f"expiry_{uuid.uuid4().hex[:8]}@example.org"

    with TestClient(main.app) as client:
        _register_and_verify(client, sent_emails, email)
        client.cookies.clear()

        send_res = client.post("/api/auth/send-otp", json={"email": email})
        assert send_res.status_code == 200
        cid = send_res.json()["challenge_id"]
        first_otp = sent_emails[-1]["otp"]

        # Immediate resend blocked by 60s cooldown
        early_resend = client.post("/api/auth/resend-otp", json={"challenge_id": cid})
        assert early_resend.status_code == 429
        assert "Retry-After" in early_resend.headers

        # Simulate expired OTP (> 300 seconds) and elapsed cooldown (> 60s)
        with TestSessionLocal() as db:
            chal = db.get(auth_db.OtpChallenge, cid)
            assert chal is not None
            chal.expires_at = auth_db.utc_now() - timedelta(seconds=10)
            chal.last_sent_at = auth_db.utc_now() - timedelta(seconds=65)
            db.commit()

        expired_res = client.post("/api/auth/verify-otp", json={"challenge_id": cid, "otp": first_otp})
        assert expired_res.status_code == 400
        assert "expired" in expired_res.json()["detail"].lower()

        # Resend issues new challenge & invalidates old challenge/OTP
        resend_res = client.post("/api/auth/resend-otp", json={"challenge_id": cid})
        assert resend_res.status_code == 200
        new_cid = resend_res.json()["challenge_id"]
        new_otp = sent_emails[-1]["otp"]

        old_attempt = client.post("/api/auth/verify-otp", json={"challenge_id": cid, "otp": first_otp})
        assert old_attempt.status_code == 401

        ok_verify = client.post("/api/auth/verify-otp", json={"challenge_id": new_cid, "otp": new_otp})
        assert ok_verify.status_code == 200


def test_otp_attempt_limits_session_binding_and_smtp_failure(isolated_auth_env):
    _, TestSessionLocal, sent_emails, smtp_state = isolated_auth_env
    email_a = f"usera_{uuid.uuid4().hex[:8]}@example.org"
    email_b = f"userb_{uuid.uuid4().hex[:8]}@example.org"

    with TestClient(main.app) as client_a, TestClient(main.app) as client_b:
        _register_and_verify(client_a, sent_emails, email_a)
        _register_and_verify(client_b, sent_emails, email_b)
        client_a.cookies.clear()
        client_b.cookies.clear()

        login_a = client_a.post("/api/auth/send-otp", json={"email": email_a})
        cid_a = login_a.json()["challenge_id"]
        otp_a = sent_emails[-1]["otp"]

        login_b = client_b.post("/api/auth/send-otp", json={"email": email_b})
        assert login_b.status_code == 200

        # Session binding: Client B cannot verify Client A's challenge
        hijack = client_b.post("/api/auth/verify-otp", json={"challenge_id": cid_a, "otp": otp_a})
        assert hijack.status_code == 401

        # 5 incorrect attempts lock out the OTP even if 6th uses the valid code
        wrong_otp = "000000" if otp_a != "000000" else "999999"
        for idx in range(5):
            r = client_a.post("/api/auth/verify-otp", json={"challenge_id": cid_a, "otp": wrong_otp})
            assert r.status_code == (401 if idx < 4 else 429)

        locked = client_a.post("/api/auth/verify-otp", json={"challenge_id": cid_a, "otp": otp_a})
        assert locked.status_code == 429

        # SMTP outage returns 503 and does not pretend OTP was sent
        smtp_state["fail"] = True
        fail_send = client_a.post("/api/auth/send-otp", json={"email": email_a})
        assert fail_send.status_code == 503

        fail_reg_email = f"failreg_{uuid.uuid4().hex[:6]}@example.org"
        fail_reg = client_a.post(
            "/api/auth/register",
            json={"full_name": "Failed Signup", "email": fail_reg_email},
        )
        assert fail_reg.status_code == 503
        with TestSessionLocal() as db:
            assert db.scalar(select(auth_db.User).where(auth_db.User.email == fail_reg_email)) is None


def test_smtp_status_endpoint_never_exposes_secrets(isolated_auth_env, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("SMTP_USERNAME", "secret-user@example.org")
    monkeypatch.setenv("SMTP_PASSWORD", "abcdefghijklmnop")
    monkeypatch.setenv("SMTP_FROM_EMAIL", "secret-user@example.org")

    with TestClient(main.app) as client:
        res = client.get("/api/auth/smtp-status")
        assert res.status_code == 200
        body = res.json()
        assert body["ready"] is True
        assert body["starttls_enabled"] is True
        assert body["smtp_username_configured"] is True
        assert body["smtp_password_configured"] is True
        assert body["smtp_from_email_configured"] is True
        raw_text = res.text
        assert "secret-user@example.org" not in raw_text
        assert "abcdefghijklmnop" not in raw_text


def test_cors_preflight_and_header_bound_otp_flow(isolated_auth_env):
    _, _, sent_emails, _ = isolated_auth_env
    email = f"cors_{uuid.uuid4().hex[:8]}@example.org"

    with TestClient(main.app) as client:
        preflight = client.options(
            "/api/auth/register",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,x-otp-session,x-csrf-token",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"
        assert preflight.headers.get("access-control-allow-credentials") == "true"
        allowed_headers = preflight.headers.get("access-control-allow-headers", "").lower()
        assert "x-otp-session" in allowed_headers
        assert "x-csrf-token" in allowed_headers

        reg = client.post(
            "/api/auth/register",
            headers={"Origin": "http://localhost:5173"},
            json={"full_name": "CORS Analyst", "email": email},
        )
        assert reg.status_code == 201, reg.text
        reg_data = reg.json()
        otp_session_token = reg_data.get("otp_session_token")
        assert isinstance(otp_session_token, str) and otp_session_token

        # Simulate browser cross-site cookie omission between localhost:5173 and 127.0.0.1:8000
        client.cookies.clear()
        otp_code = sent_emails[-1]["otp"]
        verify = client.post(
            "/api/auth/verify-otp",
            headers={
                "Origin": "http://localhost:5173",
                "X-OTP-Session": otp_session_token,
            },
            json={"challenge_id": reg_data["challenge_id"], "otp": otp_code},
        )
        assert verify.status_code == 200, verify.text
        token = verify.json()["access_token"]

        client.cookies.clear()
        me = client.get(
            "/api/auth/me",
            headers={"Origin": "http://localhost:5173", "Authorization": f"Bearer {token}"},
        )
        assert me.status_code == 200
        assert me.json()["email"] == email

        logout = client.post(
            "/api/auth/logout",
            headers={"Origin": "http://localhost:5173", "Authorization": f"Bearer {token}"},
        )
        assert logout.status_code == 200
