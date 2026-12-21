# Backend API Reference

Interactive OpenAPI documentation is automatically served by FastAPI at `/docs` and `/openapi.json`.

## Authentication Endpoints (`/api/auth`)

| Method | Path | Auth Required | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public (rate-limited) | Validate name/email/password, hash with Argon2id, create `analyst` user, issue JWT + HttpOnly/CSRF cookies (`201`, `409` on duplicate). |
| `POST` | `/api/auth/login` | Public (rate-limited) | Verify credentials in constant time, return `401` on invalid credentials or `429` when rate-limited, issue JWT + cookies (`200`). |
| `GET` | `/api/auth/me` | Bearer JWT or HttpOnly cookie | Return authenticated `UserProfileResponse` (`id`, `full_name`, `email`, `role`, `is_active`, timestamps). |
| `POST` | `/api/auth/logout` | JWT + `X-CSRF-Token` (if cookie auth) | Persist JWT `jti` into `revoked_tokens` and clear auth/CSRF cookies. |

## AI Readiness, Benchmark & Assessment Endpoints

These compatibility routes retain their original request/response contracts:

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Engine liveness, execution device (`cpu`/`cuda`), and checkpoint load status. |
| `GET` | `/api/models/status` | Per-backbone readiness, weights (`45%` / `55%`), TTA views (`3`), dimension cap (`1024`), upload limit (`50` MB). |
| `GET` | `/api/benchmark` | Serves historical evaluation metrics, confusion matrix, and training histories from `backend/data/*.json`. |
| `POST` | `/api/assessments/infer` | Multipart upload (`pre_image`, `post_image`, `event_name`, `disaster_type`, `loc_threshold`), executes ensemble inference, saves artifacts & SQLite record, returns `assessment` + `geojson`. |
| `GET` | `/api/assessments` | List persisted assessments (`limit` 1..500). |
| `GET` | `/api/assessments/{assessment_id}` | Retrieve single assessment metadata and GeoJSON features. |
| `DELETE` | `/api/assessments/{assessment_id}` | Remove assessment database record and generated disk artifacts. |
| `GET` | `/api/assessments/{assessment_id}/images/{image_kind}` | Retrieve PNG output (`pre`, `post`, `overlay`, `confidence`). |
| `GET` | `/api/assessments/{assessment_id}/geojson` | Download or inspect building damage GeoJSON (`?download=true`). |
| `GET` | `/api/assessments/{assessment_id}/report` | Generate and stream downloadable PDF disaster impact report. |
