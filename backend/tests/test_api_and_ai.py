"""Comprehensive backend, AI model, and API verification tests."""
from __future__ import annotations

import io
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
import rasterio
from fastapi.testclient import TestClient
from PIL import Image
from rasterio.transform import from_bounds

# Isolate storage during automated pytest runs so user DB stays clean.
_TMP_STORAGE = Path(tempfile.mkdtemp(prefix="terrashield_test_"))
os.environ["TERRASHIELD_STORAGE_DIR"] = str(_TMP_STORAGE)

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import main  # noqa: E402
from config import EFFNET_B2_CHECKPOINT_PATH, RESNET34_CHECKPOINT_PATH  # noqa: E402
from model_architecture import DualHeadSiameseUNet, safe_torch_load  # noqa: E402
import torch  # noqa: E402

SAMPLE_PRE = Path(
    r"C:\Users\rames\.gemini\antigravity\brain\fab5cd21-5167-4a15-bdbe-62c479f8139c\scratch\santa_pre.png"
)
SAMPLE_POST = Path(
    r"C:\Users\rames\.gemini\antigravity\brain\fab5cd21-5167-4a15-bdbe-62c479f8139c\scratch\santa_post.png"
)


def _make_png_bytes(width: int, height: int, seed: int = 1) -> bytes:
    rng = np.random.default_rng(seed)
    arr = rng.integers(0, 255, size=(height, width, 3), dtype=np.uint8)
    buf = io.BytesIO()
    Image.fromarray(arr, mode="RGB").save(buf, format="PNG")
    return buf.getvalue()


def _make_geotiff_bytes(width: int = 128, height: int = 128, seed: int = 2) -> bytes:
    rng = np.random.default_rng(seed)
    arr = rng.integers(0, 255, size=(3, height, width), dtype=np.uint8)
    transform = from_bounds(-122.72, 38.44, -122.70, 38.46, width, height)
    tmp_path = _TMP_STORAGE / f"geo_{seed}.tif"
    with rasterio.open(
        tmp_path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=3,
        dtype="uint8",
        crs="EPSG:4326",
        transform=transform,
    ) as dst:
        dst.write(arr)
    return tmp_path.read_bytes()


def test_independent_checkpoint_loading_and_shapes() -> None:
    device = torch.device("cpu")
    dummy_pre = torch.randn(1, 3, 128, 128, device=device)
    dummy_post = torch.randn(1, 3, 128, 128, device=device)

    for backbone, ckpt_path in [
        ("resnet34", RESNET34_CHECKPOINT_PATH),
        ("efficientnet_b2", EFFNET_B2_CHECKPOINT_PATH),
    ]:
        ckpt = safe_torch_load(ckpt_path, device)
        model = DualHeadSiameseUNet(backbone=backbone).to(device).eval()
        res = model.load_state_dict(ckpt["model_state_dict"], strict=True)
        assert len(res.missing_keys) == 0
        assert len(res.unexpected_keys) == 0

        with torch.no_grad():
            loc_logits, dmg_logits = model(dummy_pre, dummy_post)
            loc_tta, dmg_tta = model.predict_tta(dummy_pre, dummy_post)

        assert tuple(loc_logits.shape) == (1, 1, 128, 128)
        assert tuple(dmg_logits.shape) == (1, 4, 128, 128)
        assert tuple(loc_tta.shape) == (1, 128, 128)
        assert tuple(dmg_tta.shape) == (1, 4, 128, 128)
        assert torch.all((loc_tta >= 0.0) & (loc_tta <= 1.0))
        prob_sums = dmg_tta.sum(dim=1)
        assert torch.allclose(prob_sums, torch.ones_like(prob_sums), atol=1e-4)


def test_health_models_and_benchmark_endpoints() -> None:
    client = TestClient(main.app)

    r_health = client.get("/health")
    assert r_health.status_code == 200
    h = r_health.json()
    assert h["status"] == "ok"
    assert h["inference_ready"] is True
    assert h["checkpoints"]["resnet34"]["loaded"] is True
    assert h["checkpoints"]["efficientnet_b2"]["loaded"] is True

    r_status = client.get("/api/models/status")
    assert r_status.status_code == 200
    ms = r_status.json()
    assert ms["max_inference_dim"] == 1024
    assert ms["tta_views"] == 3
    assert ms["models"]["resnet34"]["weight"] == 0.45
    assert ms["models"]["efficientnet_b2"]["weight"] == 0.55

    r_bench = client.get("/api/benchmark")
    assert r_bench.status_code == 200
    bm = r_bench.json()
    assert bm["test_tiles"] == 933
    assert bm["headline"]["localization_f1"] == 0.8487
    assert bm["headline"]["xview2_score"] == 0.7247
    assert len(bm["ensemble_confusion_matrix"]["matrix"]) == 5
    assert len(bm["training_histories"]["resnet34"]["epochs"]) == 31
    assert len(bm["training_histories"]["efficientnet_b2"]["epochs"]) == 26


def test_upload_validation_errors() -> None:
    client = TestClient(main.app)
    valid_png = _make_png_bytes(128, 128)

    # Unsupported extension
    r_ext = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("notes.txt", b"not an image", "text/plain"),
            "post_image": ("post.png", valid_png, "image/png"),
        },
        data={"event_name": "Bad Format", "disaster_type": "wildfire", "threshold": "0.35"},
    )
    assert r_ext.status_code == 415

    # Corrupted PNG
    r_corrupt = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("pre.png", b"\x89PNG\r\n\x1a\ncorrupted", "image/png"),
            "post_image": ("post.png", valid_png, "image/png"),
        },
        data={"event_name": "Corrupt", "disaster_type": "flood", "threshold": "0.35"},
    )
    assert r_corrupt.status_code == 422

    # Tiny image < 32px
    tiny = _make_png_bytes(16, 16)
    r_tiny = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("pre.png", tiny, "image/png"),
            "post_image": ("post.png", valid_png, "image/png"),
        },
        data={"event_name": "Tiny", "disaster_type": "flood", "threshold": "0.35"},
    )
    assert r_tiny.status_code == 422

    # Threshold out of bounds
    r_thresh = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("pre.png", valid_png, "image/png"),
            "post_image": ("post.png", valid_png, "image/png"),
        },
        data={"event_name": "Bad Threshold", "disaster_type": "flood", "threshold": "0.99"},
    )
    assert r_thresh.status_code == 422

    # Invalid ID / path traversal
    assert client.get("/api/assessments/..bad").status_code == 400
    assert client.get("/api/assessments/TS-DOES-NOT-EXIST").status_code == 404


def test_dimension_alignment_and_geotiff_support() -> None:
    client = TestClient(main.app)

    # Mismatched PNG dimensions
    pre_png = _make_png_bytes(160, 128, seed=11)
    post_png = _make_png_bytes(120, 96, seed=12)
    r_mis = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("pre.png", pre_png, "image/png"),
            "post_image": ("post.png", post_png, "image/png"),
        },
        data={"event_name": "Alignment Test", "disaster_type": "earthquake", "threshold": "0.35"},
    )
    assert r_mis.status_code == 200
    rec_mis = r_mis.json()["assessment"]
    assert rec_mis["dimension_mismatch"] is True
    assert rec_mis["image_width"] == 160
    assert rec_mis["image_height"] == 128
    assert rec_mis["georeferenced"] is False

    # Georeferenced GeoTIFF
    pre_tif = _make_geotiff_bytes(128, 128, seed=21)
    post_tif = _make_geotiff_bytes(128, 128, seed=22)
    r_tif = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("pre.tif", pre_tif, "image/tiff"),
            "post_image": ("post.tif", post_tif, "image/tiff"),
        },
        data={"event_name": "GeoTIFF Test", "disaster_type": "flood", "threshold": "0.35"},
    )
    assert r_tif.status_code == 200
    payload = r_tif.json()
    assert payload["assessment"]["georeferenced"] is True
    assert payload["assessment"]["crs"] == "EPSG:4326"
    assert payload["geojson"]["metadata"]["coordinate_space"] == "EPSG:4326"


def test_end_to_end_sample_tile_persistence_geojson_and_pdf() -> None:
    if not (SAMPLE_PRE.exists() and SAMPLE_POST.exists()):
        pytest.skip("Sample Santa Rosa tile not present in scratch.")

    client = TestClient(main.app)
    r_inf = client.post(
        "/api/assessments/infer",
        files={
            "pre_image": ("santa_pre.png", SAMPLE_PRE.read_bytes(), "image/png"),
            "post_image": ("santa_post.png", SAMPLE_POST.read_bytes(), "image/png"),
        },
        data={"event_name": "Santa Rosa Wildfire Tile 012", "disaster_type": "wildfire", "threshold": "0.35"},
    )
    assert r_inf.status_code == 200
    data = r_inf.json()
    rec = data["assessment"]
    geo = data["geojson"]

    assert rec["status"] == "completed"
    assert rec["total_buildings"] > 50
    assert rec["severity"] == "CATASTROPHIC"
    assert rec["mean_loc_confidence"] > 0.7
    assert geo["type"] == "FeatureCollection"
    assert geo["metadata"]["georeferenced"] is False
    assert geo["metadata"]["coordinate_space"] == "pixel"
    assert len(geo["features"]) == rec["total_buildings"]

    aid = rec["id"]

    # Persistence check
    r_list = client.get("/api/assessments")
    assert r_list.status_code == 200
    assert any(item["id"] == aid for item in r_list.json()["assessments"])

    r_detail = client.get(f"/api/assessments/{aid}")
    assert r_detail.status_code == 200
    assert r_detail.json()["assessment"]["id"] == aid

    # Image artifacts
    for kind in ("pre", "post", "overlay", "confidence"):
        r_img = client.get(f"/api/assessments/{aid}/images/{kind}")
        assert r_img.status_code == 200
        assert r_img.headers["content-type"].startswith("image/png")

    # GeoJSON download
    r_geo = client.get(f"/api/assessments/{aid}/geojson?download=true")
    assert r_geo.status_code == 200
    assert r_geo.json()["type"] == "FeatureCollection"

    # PDF report download
    r_pdf = client.get(f"/api/assessments/{aid}/report")
    assert r_pdf.status_code == 200
    assert r_pdf.headers["content-type"] == "application/pdf"
    assert r_pdf.content.startswith(b"%PDF-")

    # Delete cleanup
    r_del = client.delete(f"/api/assessments/{aid}")
    assert r_del.status_code == 200
    assert client.get(f"/api/assessments/{aid}").status_code == 404
