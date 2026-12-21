"""Secure CLI utility to create or promote an initial TerraShield AI administrator."""
from __future__ import annotations

import argparse
import getpass
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select

from auth_db import SessionLocal, User, init_auth_db
from auth_security import hash_password, normalize_email, validate_password_strength

_EMAIL_ADAPTER = TypeAdapter(EmailStr)


def provision_admin(full_name: str, email: str, password: str) -> None:
    validated_email = str(_EMAIL_ADAPTER.validate_python(email.strip()))
    normalized = normalize_email(validated_email)
    validate_password_strength(password)
    clean_name = " ".join(full_name.strip().split())
    if len(clean_name) < 2:
        raise ValueError("Full name must be at least 2 characters.")

    init_auth_db()
    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == normalized))
        if existing is not None:
            existing.full_name = clean_name
            existing.password_hash = hash_password(password)
            existing.role = "admin"
            existing.is_active = True
            db.commit()
            print(f"Updated and promoted user '{normalized}' to role 'admin'.")
            return

        admin = User(
            full_name=clean_name,
            email=normalized,
            password_hash=hash_password(password),
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        print(f"Created initial administrator account for '{normalized}'.")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Provision an initial TerraShield AI admin account without hardcoded passwords."
    )
    parser.add_argument("--name", help="Administrator full name")
    parser.add_argument("--email", help="Administrator email address")
    args = parser.parse_args()

    try:
        full_name = args.name or input("Admin full name: ").strip()
        email = args.email or input("Admin email: ").strip()
        password = getpass.getpass("Admin password (min 8 chars, upper, lower, digit, symbol): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Error: Passwords do not match.", file=sys.stderr)
            return 1
        provision_admin(full_name, email, password)
        return 0
    except (ValidationError, ValueError) as exc:
        print(f"Validation error: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
