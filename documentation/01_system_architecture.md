# System Architecture — TerraShield AI

TerraShield AI follows a clean three-tier local/cloud-ready architecture separating presentation, REST/security orchestration, and PyTorch ensemble inference.

## Component Overview

```text
+-------------------------------------------------------------------+
|                     React 19 + TypeScript SPA                     |
|  Login/Register -> RequireAuth -> AppShell -> 9 Dashboard Pages   |
|  TanStack Query · Axios (HttpOnly Cookies + X-CSRF-Token)         |
+---------------------------------+---------------------------------+
                                  | HTTP / REST + Multipart Upload
                                  v
+-------------------------------------------------------------------+
|                    FastAPI Application (main.py)                  |
|  CORSMiddleware (credentialed)                                    |
|  ├── auth_routes.py  -> auth_security.py -> auth_db.py (SQLite)   |
|  ├── inference.py    -> preprocessing -> model decoders -> TTA    |
|  ├── geojson_service & postprocessing -> polygon classification   |
|  └── report_service  -> multi-page ReportLab PDF generation       |
+---------------------------------+---------------------------------+
                                  |
             +--------------------+--------------------+
             v                                         v
+-------------------------+               +-------------------------+
| SQLite (WAL) Database   |               | Artifact File Storage   |
| storage/terrashield.db  |               | storage/assessments/    |
| - assessments           |               | - pre.png, post.png     |
| - users                 |               | - overlay.png           |
| - revoked_tokens        |               | - confidence.png        |
+-------------------------+               | - prediction.geojson    |
                                          +-------------------------+
```

## Key Architectural Decisions
- **Relative Path Resolution:** `backend/config.py` computes `CHECKPOINTS_DIR`, `DATA_DIR`, `STORAGE_DIR`, and `ASSESSMENTS_DIR` from `BACKEND_DIR`, with `TERRASHIELD_STORAGE_DIR` env override support.
- **No Checkpoints in Database:** Binary `.pth` model weights and generated image PNGs/GeoJSON remain on disk while SQLite stores structured metadata, building statistics, user accounts, and revoked token IDs (`jti`).
- **Dual Persistence Safety:** Existing `assessments` operations run through `AssessmentRepository` (`database.py`) while authentication uses SQLAlchemy (`auth_db.py`) targeting the same SQLite database without altering assessment tables.
