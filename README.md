# TerraShield AI — Satellite-Based Disaster Impact Assessment Platform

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

---

## Architecture Overview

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
```

---

## Technology Stack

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

---

## Project Structure

```text
TerraShield-AI/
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
cd frontend
npm ci
npm run dev
```

Frontend application: `http://localhost:5173`

Register an account, complete email OTP verification, and access the disaster assessment dashboard.

---

## Testing and Verification

### Backend Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/test_auth_api.py tests/test_api_and_ai.py -v
```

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
