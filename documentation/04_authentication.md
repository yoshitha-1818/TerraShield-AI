# Authentication & Security Design

## Password & Token Cryptography
- **Password Hashing:** Explicit **Argon2id** (`argon2.Type.ID`, `time_cost=3`, `memory_cost=65536`, `parallelism=2`, `hash_len=32`, `salt_len=16`). Missing user lookups evaluate a dummy Argon2id digest to keep timing consistent.
- **Password Strength Rules:** Requires `8`–`128` characters containing at least one uppercase letter, one lowercase letter, one digit, and one special character.
- **JWT Access Tokens:** Signed with `HS256` using `TERRASHIELD_JWT_SECRET` (minimum 32 characters; auto-initialized only into runtime-only `backend/storage/.jwt_secret` if env is unset so no secret ever lives in code). Includes unique `jti`, `sub`, `role`, `iat`, `exp`.

## Sessions, Cookies & CSRF Protection
- Successful `/api/auth/register` and `/api/auth/login` responses set:
  - `terrashield_access_token` (`HttpOnly=True`, `SameSite=Lax`, `Secure` when HTTPS / `TERRASHIELD_COOKIE_SECURE=true`, `Path=/`).
  - `terrashield_csrf_token` (`HttpOnly=False`, `SameSite=Lax`, `Path=/`).
- Unsafe cookie-authenticated requests (`POST`, `PUT`, `PATCH`, `DELETE`, including `/api/auth/logout`) require a matching `X-CSRF-Token` request header validated via constant-time comparison (`hmac.compare_digest`).
- React Axios attaches `withCredentials: true` and `X-CSRF-Token` automatically without saving long-lived tokens to `localStorage`.

## Logout & Rate Limiting
- `POST /api/auth/logout` writes the token's `jti` into SQLite `revoked_tokens`, purges expired revocation rows, and clears auth/CSRF cookies. Revoked tokens are rejected with `HTTP 401`.
- Failed login attempts are tracked by a thread-safe sliding window limiter (`5` failures per `900` seconds by default) returning `HTTP 429` with `Retry-After` and generic `"Invalid email or password."` error responses on failure.

## Roles & Admin Provisioning
- Self-registered accounts receive role `analyst`.
- Never seed default passwords in code. Provision an initial `admin` interactively via:
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe create_admin.py
  ```
