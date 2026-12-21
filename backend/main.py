"""TerraShield AI FastAPI application with Dual-Head Siamese U-Net ensemble inference."""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import threading
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from auth_db import init_auth_db
from auth_routes import router as auth_router
from config import (
    ASSESSMENTS_DIR,
    CORS_ORIGIN_REGEX,
    CORS_ORIGINS,
    DATA_DIR,
    DB_PATH,
    DEFAULT_LOC_THRESHOLD,
    MAX_LOC_THRESHOLD,
    MAX_UPLOAD_BYTES,
    MIN_LOC_THRESHOLD,
)
from database import AssessmentRepository
from email_service import get_smtp_diagnostics
from geojson_service import build_geojson_collection, load_validated_geojson, save_geojson
from inference import InferenceService, InferenceUnavailableError
from postprocessing import save_rgb_png
from preprocessing import ImageValidationError, validate_upload_metadata
from report_service import generate_impact_report_pdf

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("terrashield.api")

SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")
ALLOWED_IMAGE_KINDS = {"pre", "post", "overlay", "confidence"}

inference_service = InferenceService(auto_load=False)
repository = AssessmentRepository(DB_PATH)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize auth tables immediately and warm up models in the background so port binding never stalls."""
    init_auth_db()
    smtp_diag = get_smtp_diagnostics()
    logger.info(
        "SMTP startup check: env_exists=%s ready=%s host=%s port=%s starttls=%s missing=%s",
        smtp_diag["env_file_exists"],
        smtp_diag["ready"],
        smtp_diag["smtp_host"],
        smtp_diag["smtp_port"],
        smtp_diag["starttls_enabled"],
        smtp_diag["missing_fields"],
    )
    if smtp_diag["configuration_issue"]:
        logger.warning("SMTP startup notice: %s", smtp_diag["configuration_issue"])
    logger.info("TerraShield AI backend starting up; scheduling background model initialization...")
    threading.Thread(
        target=inference_service.ensure_loaded,
        name="terrashield-model-warmup",
        daemon=True,
    ).start()
    try:
        yield
    finally:
        logger.info("TerraShield AI backend shutdown complete.")


app = FastAPI(title="TerraShield AI API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-OTP-Session", "Accept"],
    allow_private_network=True,
    expose_headers=["Content-Disposition"],
)
app.include_router(auth_router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error during %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred while processing your request."},
    )


def _validate_assessment_id(assessment_id: str) -> Path:
    if not SAFE_ID_RE.match(assessment_id):
        raise HTTPException(status_code=400, detail="Invalid assessment identifier.")
    target_dir = ASSESSMENTS_DIR / assessment_id
    return target_dir


def _load_json_artifact(filename: str) -> dict[str, Any]:
    path = DATA_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Benchmark artifact '{filename}' is not available.")
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/health")
def health() -> dict[str, Any]:
    status = inference_service.get_status()
    return {
        "status": "ok",
        "inference_ready": status["inference_ready"],
        "device": status["device"],
        "gpu_name": status["gpu_name"],
        "checkpoints": {
            k: {
                "installed": v["checkpoint_present"],
                "loaded": v["loaded"],
                "filename": v["checkpoint_filename"],
            }
            for k, v in status["models"].items()
        },
        "message": (
            "Dual-Head Siamese U-Net ensemble (ResNet-34 + EfficientNet-B2) is online and ready."
            if status["inference_ready"]
            else "API online, but one or more model checkpoints are unavailable."
        ),
    }


@app.get("/api/models/status")
def models_status() -> dict[str, Any]:
    status = inference_service.get_status()
    status["max_upload_mb"] = MAX_UPLOAD_BYTES // (1024 * 1024)
    status["default_loc_threshold"] = DEFAULT_LOC_THRESHOLD
    return status


@app.get("/api/benchmark")
def benchmark() -> dict[str, Any]:
    comp_report = _load_json_artifact("comprehensive_metrics_report.json")
    test_report = _load_json_artifact("test_metrics_report.json")
    cm_data = _load_json_artifact("cm_ensemble.json")
    histories = _load_json_artifact("training_histories.json")

    return {
        "source": "TerraShield AI Project Evaluation (933 Untouched xView2 Test Tiles)",
        "test_tiles": 933,
        "buildings_analyzed": 12486,
        "headline": {
            "model": "Multi-Backbone Ensemble (ResNet-34 45% + EfficientNet-B2 55%)",
            "localization_f1": 0.8487,
            "localization_iou": 0.7371,
            "damage_macro_f1": 0.6716,
            "damage_miou": 0.5179,
            "xview2_score": 0.7247,
            "destroyed_f1": 0.7209,
            "minor_damage_f1": 0.4810,
        },
        "model_comparison": [
            {
                "method": "Single-Stage ResNet-34 Baseline",
                "epochs": "20",
                "loc_f1": 0.6120,
                "damage_macro_f1": 0.3700,
                "destroyed_f1": 0.5410,
                "minor_f1": 0.1008,
                "xview2_score": 0.4430,
            },
            {
                "method": "Dual-Head Siamese U-Net (Initial)",
                "epochs": "20",
                "loc_f1": 0.7432,
                "damage_macro_f1": 0.6294,
                "destroyed_f1": 0.7015,
                "minor_f1": 0.4109,
                "xview2_score": 0.6635,
            },
            {
                "method": "Dual-Head Siamese U-Net (Fine-Tuned)",
                "epochs": "31",
                "loc_f1": 0.7588,
                "damage_macro_f1": 0.6556,
                "destroyed_f1": 0.7102,
                "minor_f1": 0.4385,
                "xview2_score": 0.6866,
            },
            {
                "method": "Dual-Head Siamese U-Net + TTA (Threshold 0.35)",
                "epochs": "31",
                "loc_f1": 0.7652,
                "damage_macro_f1": 0.6624,
                "destroyed_f1": 0.7173,
                "minor_f1": 0.4468,
                "xview2_score": 0.6932,
            },
            {
                "method": "Multi-Backbone Ensemble (ResNet-34 + EfficientNet-B2)",
                "epochs": "31 / 26",
                "loc_f1": 0.8487,
                "damage_macro_f1": 0.6716,
                "destroyed_f1": 0.7209,
                "minor_f1": 0.4810,
                "xview2_score": 0.7247,
            },
            {
                "method": "Polygon-Guided Cadastre (Dataset Footprints Given)",
                "epochs": "31",
                "loc_f1": 1.0000,
                "damage_macro_f1": 0.7667,
                "destroyed_f1": 0.8501,
                "minor_f1": 0.5432,
                "xview2_score": 0.8367,
            },
        ],
        "per_class_metrics": comp_report["per_class_metrics"],
        "multiclass_summary": comp_report["multiclass_summary"],
        "single_backbone_test_report": test_report,
        "ensemble_confusion_matrix": cm_data,
        "training_histories": histories,
    }


@app.post("/api/assessments/infer")
async def infer_assessment(
    pre_image: UploadFile = File(...),
    post_image: UploadFile = File(...),
    event_name: str = Form("Satellite Damage Assessment"),
    disaster_type: str = Form("wildfire"),
    threshold: float = Form(DEFAULT_LOC_THRESHOLD),
) -> dict[str, Any]:
    if not (MIN_LOC_THRESHOLD <= threshold <= MAX_LOC_THRESHOLD):
        raise HTTPException(
            status_code=422,
            detail=f"Localization threshold must be between {MIN_LOC_THRESHOLD} and {MAX_LOC_THRESHOLD}.",
        )

    clean_event = event_name.strip()[:120] or "Satellite Damage Assessment"
    clean_type = disaster_type.strip().lower()[:60] or "other"

    try:
        validate_upload_metadata(pre_image.filename, pre_image.content_type, "Pre-disaster")
        validate_upload_metadata(post_image.filename, post_image.content_type, "Post-disaster")
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    pre_bytes = await pre_image.read()
    post_bytes = await post_image.read()

    await run_in_threadpool(inference_service.ensure_loaded)
    if not inference_service.is_ready:
        raise HTTPException(
            status_code=503,
            detail="Inference engine is unavailable because required model checkpoints are missing or failed to load.",
        )

    try:
        prepared, postprocess, elapsed_ms = await run_in_threadpool(
            inference_service.run_pair_inference,
            pre_bytes,
            post_bytes,
            pre_image.filename or "pre.png",
            post_image.filename or "post.png",
            float(threshold),
        )
    except ImageValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except InferenceUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Inference failed")
        raise HTTPException(
            status_code=500,
            detail="Model inference failed unexpectedly. Check server logs for diagnostics.",
        ) from exc

    now_utc = datetime.now(timezone.utc)
    assessment_id = f"TS-{now_utc.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    artifact_dir = ASSESSMENTS_DIR / assessment_id
    artifact_dir.mkdir(parents=True, exist_ok=True)

    try:
        save_rgb_png(prepared.pre_rgb_np, artifact_dir / "pre.png")
        save_rgb_png(prepared.post_rgb_np, artifact_dir / "post.png")
        save_rgb_png(postprocess.overlay_rgb, artifact_dir / "overlay.png")
        save_rgb_png(postprocess.confidence_rgb, artifact_dir / "confidence.png")

        inf_w, inf_h = prepared.inference_size
        orig_w, orig_h = prepared.original_pre_size
        geojson_obj = build_geojson_collection(
            features=postprocess.features,
            assessment_id=assessment_id,
            event_name=clean_event,
            disaster_type=clean_type,
            image_width=inf_w,
            image_height=inf_h,
            orig_width=orig_w,
            orig_height=orig_h,
            geo=prepared.geo,
        )
        save_geojson(geojson_obj, artifact_dir / "prediction.geojson")

        record = repository.save_assessment(
            {
                "id": assessment_id,
                "event_name": clean_event,
                "disaster_type": clean_type,
                "created_at": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "status": "completed",
                "loc_threshold": round(float(threshold), 4),
                "image_width": inf_w,
                "image_height": inf_h,
                "original_pre_size": list(prepared.original_pre_size),
                "original_post_size": list(prepared.original_post_size),
                "dimension_mismatch": prepared.dimension_mismatch,
                "georeferenced": prepared.geo.georeferenced,
                "crs": prepared.geo.crs,
                "bounds_wgs84": prepared.geo.bounds_wgs84,
                "total_buildings": postprocess.total_buildings,
                "no_damage_count": postprocess.no_damage_count,
                "minor_damage_count": postprocess.minor_damage_count,
                "major_damage_count": postprocess.major_damage_count,
                "destroyed_count": postprocess.destroyed_count,
                "damaged_buildings": postprocess.damaged_buildings,
                "damaged_percentage": postprocess.damaged_percentage,
                "severity": postprocess.severity,
                "mean_loc_confidence": postprocess.mean_loc_confidence,
                "pixel_areas": postprocess.pixel_areas,
                "inference_time_ms": elapsed_ms,
                "model_version": "Dual-Head Siamese U-Net Ensemble (ResNet-34 45% + EfficientNet-B2 55%, 3-view TTA)",
            }
        )
    except Exception as exc:
        shutil.rmtree(artifact_dir, ignore_errors=True)
        logger.exception("Failed persisting assessment artifacts for %s", assessment_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to persist assessment results to storage.",
        ) from exc

    return {
        "assessment": record,
        "geojson": geojson_obj,
    }


@app.get("/api/assessments")
def list_assessments(limit: int = 100) -> dict[str, Any]:
    safe_limit = max(1, min(limit, 500))
    items = repository.list_assessments(limit=safe_limit)
    return {"assessments": items, "count": len(items)}


@app.get("/api/assessments/{assessment_id}")
def get_assessment(assessment_id: str) -> dict[str, Any]:
    artifact_dir = _validate_assessment_id(assessment_id)
    record = repository.get_assessment(assessment_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    geojson_path = artifact_dir / "prediction.geojson"
    geojson_obj = None
    if geojson_path.exists():
        try:
            geojson_obj = load_validated_geojson(geojson_path)
        except Exception as exc:
            raise HTTPException(status_code=500, detail="Stored GeoJSON failed validation.") from exc
    return {"assessment": record, "geojson": geojson_obj}


@app.delete("/api/assessments/{assessment_id}")
def delete_assessment(assessment_id: str) -> dict[str, Any]:
    artifact_dir = _validate_assessment_id(assessment_id)
    deleted = repository.delete_assessment(assessment_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    if artifact_dir.exists():
        shutil.rmtree(artifact_dir, ignore_errors=True)
    return {"deleted": True, "id": assessment_id}


@app.get("/api/assessments/{assessment_id}/images/{image_kind}")
def get_assessment_image(assessment_id: str, image_kind: str) -> FileResponse:
    if image_kind not in ALLOWED_IMAGE_KINDS:
        raise HTTPException(status_code=400, detail="Unsupported image kind.")
    artifact_dir = _validate_assessment_id(assessment_id)
    record = repository.get_assessment(assessment_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    img_path = artifact_dir / f"{image_kind}.png"
    if not img_path.exists():
        raise HTTPException(status_code=404, detail="Assessment image artifact not found.")
    return FileResponse(str(img_path), media_type="image/png")


@app.get("/api/assessments/{assessment_id}/geojson")
def get_assessment_geojson(assessment_id: str, download: bool = False) -> Response:
    artifact_dir = _validate_assessment_id(assessment_id)
    record = repository.get_assessment(assessment_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    geojson_path = artifact_dir / "prediction.geojson"
    if not geojson_path.exists():
        raise HTTPException(status_code=404, detail="GeoJSON output not found.")
    try:
        geojson_obj = load_validated_geojson(geojson_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Stored GeoJSON is invalid.") from exc

    headers = {}
    if download:
        headers["Content-Disposition"] = f'attachment; filename="{assessment_id}.geojson"'
    return JSONResponse(content=geojson_obj, media_type="application/geo+json", headers=headers)


@app.get("/api/assessments/{assessment_id}/report")
def get_assessment_report(assessment_id: str) -> Response:
    artifact_dir = _validate_assessment_id(assessment_id)
    record = repository.get_assessment(assessment_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    geojson_path = artifact_dir / "prediction.geojson"
    if not geojson_path.exists():
        raise HTTPException(status_code=404, detail="Assessment artifacts are incomplete.")
    try:
        geojson_obj = load_validated_geojson(geojson_path)
        pdf_bytes = generate_impact_report_pdf(record, artifact_dir, geojson_obj)
    except Exception as exc:
        logger.exception("Failed generating PDF report for %s", assessment_id)
        raise HTTPException(status_code=500, detail="Failed to generate PDF report.") from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="TerraShield_Report_{assessment_id}.pdf"'
        },
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        app,
        host=os.getenv("TERRASHIELD_HOST", "0.0.0.0"),
        port=int(os.getenv("TERRASHIELD_PORT", "8000")),
        reload=False,
    )
