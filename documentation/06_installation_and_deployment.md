# Installation, Running & Deployment Guide

## Prerequisites
- **Python:** 3.11+ (tested on Python 3.13)
- **Node.js:** 20+ with `npm`
- **Model Weights:** `dual_head_siamese_best.pth` and `dual_head_efficientnet_b2_best.pth` placed in `backend/checkpoints/`

## 1. Environment Configuration
1. **Backend:** Copy `backend/.env.example` to `backend/.env`:
   - Generate a random secret:
     ```powershell
     python -c "import secrets; print(secrets.token_urlsafe(64))"
     ```
   - Set `TERRASHIELD_JWT_SECRET=<generated-secret>`.
   - Set `TERRASHIELD_COOKIE_SECURE=true` behind HTTPS reverse proxies in production.
2. **Frontend:** Check `frontend/.env`:
   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000
   ```

## 2. Install Dependencies
**Backend:**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

**Frontend:**
```powershell
cd frontend
npm ci
```

## 3. Database & Initial Admin Provisioning
The backend initializes `assessments`, `users`, and `revoked_tokens` automatically on startup inside `backend/storage/terrashield.db`. Create an initial admin account interactively without storing any secret in source code:
```powershell
cd backend
.\.venv\Scripts\python.exe create_admin.py
```

## 4. Run Locally (Development)
Start backend (single worker cleanly avoids Windows multiprocessing reloader issues):
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8000
```
Start frontend:
```powershell
cd frontend
npm run dev
```

## 5. Production Build Check
```powershell
cd frontend
npx tsc --noEmit
npm run build
```
Serve `frontend/dist` behind HTTPS (Nginx/Caddy/Cloudflare) proxying `/api`, `/health`, and `/openapi.json` to FastAPI so HttpOnly+Secure cookies share the same origin cleanly.
