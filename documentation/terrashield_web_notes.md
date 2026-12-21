# TerraShield AI — Phase 2 API integration scaffold

## Frontend
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173.

## Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

## API
- `GET /health` — API and checkpoint presence.
- `GET /api/benchmark` — reported xView2 benchmark metrics.
- `POST /api/assessments/infer` — validates pre/post image uploads and threshold. It deliberately returns a clear 503 until the actual checkpoint files are installed, and a 501 until checkpoint state-dict compatibility and the notebook inference adapter are verified. It never fabricates a prediction.

## Checkpoints
Put both files under `backend/checkpoints/`:
- `dual_head_siamese_best.pth` (ResNet-34)
- `dual_head_efficientnet_b2_best.pth` (EfficientNet-B2)

## Important
The custom inference notebook defines the production pipeline: ImageNet normalization, image alignment and max dimension 1024, three-view TTA (original/horizontal flip/vertical flip), ensemble weights 0.45/0.55, localization threshold 0.35, polygon vectorization and probability-sum majority voting. The server adapter must preserve these details. The uploaded EfficientNet checkpoint has so far appeared as extracted archive components rather than a verified `.pth`, and the ResNet checkpoint has not yet been provided. Therefore live predictions are intentionally disabled.
