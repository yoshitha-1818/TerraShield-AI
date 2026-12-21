# TerraShield AI — Satellite-Based Disaster Impact Assessment Platform

<<<<<<< HEAD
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
=======
TerraShield AI is an AI-powered satellite imagery analysis platform that compares pre-disaster and post-disaster satellite images to identify building footprints, classify structural damage, generate geospatial damage polygons, and produce comprehensive disaster impact reports.

The platform uses a trained Dual-Head Siamese U-Net deep learning ensemble comprising ResNet-34 (45%) and EfficientNet-B2 (55%) to perform building localization and four-class structural damage classification based on the xView2 damage severity taxonomy. It integrates geospatial image processing, Test-Time Augmentation, memory-efficient inference, interactive visualization, and automated reporting into a unified disaster assessment workflow.

## Key Features

### 1. Deep Learning-Based Disaster Damage Assessment

- Dual-Head Siamese U-Net ensemble architecture combining ResNet-34 (45%) and EfficientNet-B2 (55%).
- Automated building footprint localization and structural damage classification.
- Four xView2 damage severity categories: No Damage, Minor Damage, Major Damage, and Destroyed.
- Three-view Test-Time Augmentation (Original, Horizontal Flip, and Vertical Flip).
- Memory-safe 1024-pixel tiling and resizing guard for efficient image processing.
- Pre-disaster and post-disaster image comparison.

### 2. Geospatial Image Processing and Mapping

- Supports PNG, JPG, JPEG, WebP, and GeoTIFF imagery.
- Preserves source Coordinate Reference System (CRS) and transforms georeferenced results into WGS84 coordinates.
- Generates georeferenced GeoJSON building and damage polygons.
- Automatic pixel-space fallback for images without spatial reference information.
- Interactive geographic visualization using React Leaflet and OpenStreetMap.

### 3. Interactive Intelligence Dashboard

The application provides a nine-section dashboard covering the complete disaster assessment workflow:

- **Overview Dashboard:** Interactive 3D Earth visualization and live telemetry.
- **New Assessment Wizard:** Guided five-step assessment creation workflow.
- **Assessment Results:** Building-level damage predictions and visual damage overlays.
- **Interactive GeoJSON Map:** Geographic visualization of detected building polygons.
- **Analytics Dashboard:** Damage severity distribution and assessment statistics using Recharts.
- **Assessment History:** Persistent records of previous disaster assessments.
- **Disaster Impact Reports:** Downloadable multi-page PDF reports.
- **Model Information:** Model architecture details and historical xView2 benchmarks.
- **Settings and API Inspector:** Application configuration and live OpenAPI inspection.

### 4. Authentication and Security

Python-based email OTP authentication with layered security mechanisms:

- Cryptographically generated six-digit OTPs using Python `secrets`.
- Gmail SMTP STARTTLS email delivery.
- HMAC-SHA256 hashed OTP challenge storage.
- Five-minute OTP expiration and 60-second resend cooldown.
- Maximum five verification attempts.
- Argon2id password hashing.
- HS256 JWT session management.
- HttpOnly and SameSite cookie protection.
- CSRF double-submit protection.
- X-OTP-Session header binding.
- JTI-based token revocation during logout.
- Sliding-window rate limiting.

### 5. Persistent Storage and Reporting

- SQLite database with Write-Ahead Logging (WAL).
- Persistent storage for assessments, users, OTP challenges, and revoked tokens.
- Downloadable GeoJSON polygon exports.
- CSV damage statistics.
- Multi-page PDF disaster impact reports generated using ReportLab.
>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e

---

## Architecture Overview

<<<<<<< HEAD
```text
React 19 + Vite Frontend (http://localhost:5173)
   │  Axios (Bearer JWT + HttpOnly cookies + CSRF + X-OTP-Session)
   ▼
FastAPI Backend (http://127.0.0.1:8000)
   ├── /api/auth/*        ──► Python Email OTP + Gmail SMTP + JWT Security
   ├── /api/assessments/* ──► Preprocessing ──► Siamese U-Net Ensemble ──► Postprocessing
   ├── /api/reports/*     ──► GeoJSON & ReportLab PDF Generator
   └── SQLite WAL DB      ──► backend/storage/terrashield.db
=======
TerraShield AI follows a decoupled client-server architecture consisting of a React frontend, FastAPI backend, deep learning inference pipeline, authentication services, and persistent SQLite storage.

```text
React 19 + Vite Frontend
http://localhost:5173
          |
          | Axios
          | JWT + HttpOnly Cookies
          | CSRF + X-OTP-Session
          |
          v
FastAPI Backend
http://127.0.0.1:8000
          |
    +-----+------------------+
    |          |             |
    v          v             v
Authentication AI Inference Reports
    |          |             |
    v          v             v
Email OTP   Preprocessing  GeoJSON
JWT Security     |         PDF Generator
    |            v             |
    |      Siamese U-Net       |
    |        Ensemble          |
    |            |             |
    +------------+-------------+
                 |
                 v
            SQLite WAL DB
```

### AI Inference Pipeline

```text
Pre-Disaster Image + Post-Disaster Image
                  |
                  v
          Image Preprocessing
                  |
                  v
        Dual-Head Siamese U-Net
                  |
        +---------+----------+
        |                    |
        v                    v
     ResNet-34          EfficientNet-B2
       45%                   55%
        |                    |
        +---------+----------+
                  |
                  v
        Test-Time Augmentation
                  |
                  v
        Building Localization
                  |
                  v
        Damage Classification
                  |
                  v
           Postprocessing
                  |
          +-------+-------+
          |               |
          v               v
       GeoJSON       Damage Statistics
          |               |
          +-------+-------+
                  |
                  v
          Impact Report PDF
>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e
```

---

## Technology Stack

<<<<<<< HEAD
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Motion, React Router, TanStack Query, Axios, Recharts, React Leaflet, Lucide Icons.
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic v2 (`EmailStr`), SQLAlchemy 2, SQLite (WAL), `python-dotenv`, `smtplib` (STARTTLS), Argon2id (`argon2-cffi`), PyJWT, PyTorch, Torchvision, Rasterio, Shapely, ReportLab.
=======
| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4, Motion |
| Routing & State | React Router, TanStack Query |
| HTTP Communication | Axios |
| Visualization | Recharts, React Leaflet, Lucide Icons |
| Backend | Python 3.13, FastAPI, Uvicorn |
| Validation | Pydantic v2, EmailStr |
| Database | SQLite WAL, SQLAlchemy 2 |
| Deep Learning | PyTorch, Torchvision |
| Geospatial Processing | Rasterio, Shapely |
| Authentication | Argon2id, PyJWT, HMAC-SHA256 |
| Email Delivery | Gmail SMTP STARTTLS |
| Report Generation | ReportLab |
| Testing | Pytest, TypeScript Compiler |
>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e

---

## Project Structure

```text
TerraShield-AI/
<<<<<<< HEAD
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
=======
│
├── frontend/
│   ├── public/                  # Static assets and sample thumbnails
│   ├── src/                     # Pages, components, contexts and services
│   ├── index.html               # Application entry point
│   ├── package.json             # Frontend dependencies and scripts
│   ├── package-lock.json        # Locked dependency graph
│   └── vite.config.ts           # Vite configuration
│
├── backend/
│   ├── checkpoints/             # Trained model weights (excluded from Git)
│   ├── data/                    # Historical xView2 benchmark metrics
│   ├── tests/                   # Authentication and AI inference tests
│   ├── main.py                  # FastAPI application entry point
│   ├── config.py                # Application and environment configuration
│   ├── inference.py              # Ensemble inference and model lifecycle
│   ├── model_architecture.py    # Dual-Head Siamese U-Net architectures
│   ├── preprocessing.py         # Image conversion and CRS alignment
│   ├── postprocessing.py        # Thresholding and polygon processing
│   ├── geojson_service.py       # GeoJSON generation and validation
│   ├── report_service.py        # PDF impact report generation
│   ├── database.py              # Assessment database operations
│   ├── auth_db.py               # Authentication database models
│   ├── auth_security.py         # Password, JWT and security utilities
│   ├── otp_service.py           # OTP generation and verification
│   ├── email_service.py         # SMTP email delivery
│   ├── auth_routes.py           # Authentication API endpoints
│   ├── create_admin.py          # Initial administrator provisioning
│   ├── requirements.txt         # Backend dependencies
│   └── .env.example             # Backend environment template
│
├── datasets/                    # Sample satellite image datasets
├── notebooks/                   # Training and evaluation notebooks
├── results/                     # Evaluation results and visualizations
├── reports/                     # Sample generated PDF reports
├── documentation/               # Technical documentation
├── .env.example                 # Root environment reference
├── .gitignore                   # Excluded files and environment settings
└── README.md                    # Project documentation
```

---

## Installation and Execution

### Prerequisites

- Python 3.13
- Node.js and npm
- Git
- Gmail account with Google App Password
- Trained model checkpoint files

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd TerraShield-AI
```

### 2. Configure Model Checkpoints

The trained model weights exceed GitHub's 100 MB per-file limit and are therefore excluded from source control.

Place both trained checkpoint files inside `backend/checkpoints/`:

```text
backend/checkpoints/
├── dual_head_siamese_best.pth
└── dual_head_efficientnet_b2_best.pth
```

Approximate checkpoint sizes:

- `dual_head_siamese_best.pth` — 274 MB
- `dual_head_efficientnet_b2_best.pth` — 134 MB

Both checkpoints are required for the complete ensemble inference pipeline.

### 3. Configure Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure the required environment variables.

Configure:

- `TERRASHIELD_JWT_SECRET` — Cryptographically random secret of at least 32 characters.
- `SMTP_HOST` — `smtp.gmail.com`
- `SMTP_PORT` — `587`
- `SMTP_USERNAME` — Gmail address.
- `SMTP_PASSWORD` — 16-character Google App Password.
- `SMTP_FROM_EMAIL` — Sender email address.
- `SMTP_FROM_NAME` — `TerraShield AI`

Create `frontend/.env`:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Never commit actual `.env` files or credentials.

### 4. Start the Backend

Navigate to the backend directory:

```powershell
cd backend
python -m venv .venv
```

Install dependencies:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start the FastAPI server:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Backend: `http://127.0.0.1:8000`

API documentation: `http://127.0.0.1:8000/docs`

Health check: `http://127.0.0.1:8000/health`

SMTP diagnostics: `http://127.0.0.1:8000/api/auth/smtp-status`

### 5. Start the Frontend

Open another terminal:

```bash
>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e
cd frontend
npm ci
npm run dev
```
<<<<<<< HEAD
Open `http://localhost:5173`, register with your email or sign in, enter the 6-digit OTP sent to your inbox, and access the dashboard.

---

## Testing & Verification

### Backend Tests
=======

Frontend application: `http://localhost:5173`

Register an account, complete email OTP verification, and access the disaster assessment dashboard.

---

## Testing and Verification

### Backend Tests

>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_auth_api.py tests/test_api_and_ai.py -v
```

<<<<<<< HEAD
### Frontend TypeScript & Production Build
```powershell
cd frontend
npx tsc --noEmit
npm run build
```
=======
### Frontend TypeScript Validation

```bash
cd frontend
npx tsc --noEmit
```

### Production Build

```bash
npm run build
```

---

## Documentation

Detailed technical guides are available in the `documentation/` directory:

- System Architecture
- Backend API Reference
- AI Model Architecture and Pipeline
- Authentication and Security
- Datasets and Notebooks
- Installation, Running and Deployment

---

## Security Considerations

- Keep all credentials and environment-specific configuration outside source control.
- Store trained model checkpoints separately from the Git repository.
- Use strong JWT signing secrets.
- Configure secure cookie settings and HTTPS for production deployment.
- Restrict CORS origins according to the deployment environment.
- Never expose authentication secrets or sensitive database files.

---

## Project Objective

TerraShield AI demonstrates the integration of deep learning, computer vision, remote sensing, and geospatial technologies for automated disaster impact assessment. By combining building localization, structural damage classification, geographic visualization, and automated reporting, it provides a unified platform for converting satellite imagery into structured disaster intelligence.

**TerraShield AI — From Satellite Imagery to Actionable Disaster Intelligence.**
>>>>>>> 9c602d6414ce7b3c2a35853093efc4d6fc7bef6e
