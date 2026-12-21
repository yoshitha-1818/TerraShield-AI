# TerraShield AI — Satellite-Based Disaster Impact Assessment Platform

TerraShield AI compares pre-disaster and post-disaster satellite imagery using a trained **Dual-Head Siamese U-Net** deep learning ensemble (**ResNet-34 45% + EfficientNet-B2 55%**) to localize building footprints, classify structural damage into four xView2 severity classes, export georeferenced or pixel-space GeoJSON polygons, and generate PDF disaster impact reports.

---

## Key Features

- **Ensemble Satellite Damage Inference:** Dual-Head Siamese U-Net ensemble (ResNet-34 + EfficientNet-B2) with 3-view Test-Time Augmentation (Original, Horizontal Flip, Vertical Flip) and 1024 px memory-safe tiling/resizing guard.
- **GeoTIFF & Standard Raster Support:** Processes PNG, JPG, JPEG, WebP, and GeoTIFF imagery; preserves source CRS & WGS84 coordinates for OpenStreetMap projection and falls back transparently to pixel space when unreferenced.
- **9-Page Intelligence Dashboard (React + TypeScript):**
  - Overview Dashboard (interactive 3D Earth & live telemetry)
  - 5-Step New Assessment Wizard
  - Assessment Results & Damage Overlay Viewer
  - Interactive GeoJSON Map (React Leaflet)
  - Analytics Dashboard (Recharts severity breakdown)
  - Assessment History
  - Disaster Impact PDF Reports
  - Model Information & Historical xView2 Benchmarks
  - Settings & Live OpenAPI Inspector
- **Python Email OTP Two-Factor Authentication:** Cryptographically generated 6-digit OTPs (`secrets`), Gmail SMTP STARTTLS delivery, HMAC-SHA256 hashed challenge storage (never plaintext), 5-minute expiry, 60-second resend cooldown, max 5 attempts, HS256 JWT sessions, `HttpOnly`/`SameSite` cookies, CSRF double-submit protection, `X-OTP-Session` header binding, JTI revocation on logout, and sliding-window rate limiting.
- **Persistent Storage & Exports:** SQLite WAL storage for `assessments`, `users`, `otp_challenges`, and `revoked_tokens`, plus downloadable GeoJSON vector polygons, CSV statistics, and multi-page PDF reports.

---

## Architecture Overview

```text
React 19 + Vite Frontend (http://localhost:5173)
   │  Axios (Bearer JWT + HttpOnly cookies + CSRF + X-OTP-Session)
   ▼
FastAPI Backend (http://127.0.0.1:8000)
   ├── /api/auth/*        ──► Python Email OTP + Gmail SMTP + JWT Security
   ├── /api/assessments/* ──► Preprocessing ──► Siamese U-Net Ensemble ──► Postprocessing
   ├── /api/reports/*     ──► GeoJSON & ReportLab PDF Generator
   └── SQLite WAL DB      ──► backend/storage/terrashield.db
```

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion, React Router, TanStack Query, Axios, Recharts, React Leaflet, Lucide Icons.
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic v2 (`EmailStr`), SQLAlchemy 2, SQLite (WAL), `python-dotenv`, `smtplib` (STARTTLS), Argon2id (`argon2-cffi`), PyJWT, PyTorch, Torchvision, Rasterio, Shapely, ReportLab.

---

## Project Structure

```text
TerraShield-AI/
├── frontend/                  # React + TypeScript + Vite web application
│   ├── public/                # Static assets & sample thumbnails
│   ├── src/                   # Pages, auth components, contexts, services, types
│   ├── index.html             # App shell entrypoint
│   ├── package.json           # Frontend dependencies & scripts
│   ├── package-lock.json      # Locked frontend dependency graph
│   └── vite.config.ts         # Vite dev server & proxy configuration
├── backend/                   # FastAPI inference & authentication server
│   ├── checkpoints/           # Local placement for trained .pth weights (not in Git)
│   ├── data/                  # Historical xView2 benchmark JSON metrics & matrices
│   ├── tests/                 # Automated pytest suites (OTP/JWT auth & AI inference)
│   ├── main.py                # FastAPI application entrypoint & CORS middleware
│   ├── config.py              # Paths, inference constants, CORS, JWT & SMTP settings
│   ├── inference.py           # Ensemble TTA predictor & model lifecycle
│   ├── model_architecture.py  # DualHeadSiameseUNet ResNet-34 / EfficientNet-B2 decoders
│   ├── preprocessing.py       # RGB conversion, GeoTIFF CRS reading & alignment
│   ├── postprocessing.py      # Localization thresholding, majority voting & polygon filter
│   ├── geojson_service.py     # GeoJSON builder & validator
│   ├── report_service.py      # PDF disaster impact report generator
│   ├── database.py            # SQLite repository for assessments
│   ├── auth_db.py             # SQLAlchemy models (users, otp_challenges, revoked_tokens)
│   ├── auth_security.py       # Argon2id, JWT, CSRF & rate-limiting helpers
│   ├── otp_service.py         # Cryptographic 6-digit OTP lifecycle & verification
│   ├── email_service.py       # Gmail SMTP STARTTLS email delivery & diagnostics
│   ├── auth_routes.py         # /api/auth/register, send-otp, verify-otp, resend-otp, me, logout
│   ├── create_admin.py        # CLI utility to provision initial admin accounts
│   ├── requirements.txt       # Backend Python dependencies
│   └── .env.example           # Documented backend environment variables template
├── datasets/                  # Sample GeoTIFF & processed PNG disaster image pairs
├── notebooks/                 # Training & evaluation Jupyter notebooks (01–07)
├── results/                   # Evaluation visualizations, metrics & sample GeoJSONs
├── reports/                   # Sample generated PDF impact report
├── documentation/             # Technical guides (architecture, API, AI, auth, setup)
├── .env.example               # Combined root environment reference template
├── .gitignore                 # Excludes .env secrets, .venv, node_modules, dist, .db & .pth
└── README.md                  # Project overview & setup guide
```

See technical guides in [`documentation/`](documentation/):
1. [System Architecture](documentation/01_system_architecture.md)
2. [Backend API Reference](documentation/02_backend_api.md)
3. [AI Model Architecture & Pipeline](documentation/03_ai_model_architecture.md)
4. [Authentication & Security](documentation/04_authentication.md)
5. [Datasets & Notebooks](documentation/05_datasets_and_notebooks.md)
6. [Installation, Running & Deployment](documentation/06_installation_and_deployment.md)

---

## Installation & Execution

### 1. Model Checkpoints (Required for AI Inference)
The trained weights exceed GitHub's 100 MB per-file limit (`dual_head_siamese_best.pth` ~274 MB, `dual_head_efficientnet_b2_best.pth` ~134 MB) and are excluded from source control. Place both files inside `backend/checkpoints/` before running inference:
- `backend/checkpoints/dual_head_siamese_best.pth`
- `backend/checkpoints/dual_head_efficientnet_b2_best.pth`

### 2. Configure Environment Variables
Never commit real `.env` files or credentials.

1. Copy `backend/.env.example` to `backend/.env`:
   - Set `TERRASHIELD_JWT_SECRET` to a cryptographically random 32+ character string.
   - Set Gmail SMTP credentials (`SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USERNAME`, 16-character Google App Password in `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME=TerraShield AI`).
2. Create `frontend/.env` containing:
   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000
   ```

### 3. Start Backend Server (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Verify backend health and SMTP readiness:
- Health check: `http://127.0.0.1:8000/health`
- SMTP diagnostics (non-sensitive): `http://127.0.0.1:8000/api/auth/smtp-status`

### 4. Start Frontend Server (React + Vite)
```powershell
cd frontend
npm ci
npm run dev
```
Open `http://localhost:5173`, register with your email or sign in, enter the 6-digit OTP sent to your inbox, and access the dashboard.

---

## Testing & Verification

### Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_auth_api.py tests/test_api_and_ai.py -v
```

### Frontend TypeScript & Production Build
```powershell
cd frontend
npx tsc --noEmit
npm run build
```
