"""Postprocessing: thresholding, polygon majority voting, stats, and visual overlays."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import rasterio.features
import shapely.geometry
from PIL import Image

from config import DAMAGE_COLORS_RGB, DAMAGE_LABELS, MIN_POLYGON_AREA_PIXELS

# Magma-inspired 8-stop LUT for rendering localization confidence without matplotlib dependency.
_MAGMA_STOPS = np.array(
    [
        [0, 0, 4],
        [28, 16, 68],
        [79, 18, 123],
        [129, 37, 129],
        [181, 54, 122],
        [229, 80, 100],
        [251, 135, 97],
        [254, 194, 135],
        [252, 253, 191],
    ],
    dtype=np.float32,
)


@dataclass
class PostprocessResult:
    final_mask: np.ndarray
    features: list[dict[str, Any]]
    total_buildings: int
    no_damage_count: int
    minor_damage_count: int
    major_damage_count: int
    destroyed_count: int
    damaged_buildings: int
    damaged_percentage: float
    severity: str
    mean_loc_confidence: float
    pixel_areas: dict[str, int]
    overlay_rgb: np.ndarray
    confidence_rgb: np.ndarray


def _apply_magma_lut(prob_map: np.ndarray) -> np.ndarray:
    clamped = np.clip(prob_map, 0.0, 1.0)
    scaled = clamped * (len(_MAGMA_STOPS) - 1)
    idx0 = np.floor(scaled).astype(np.int32)
    idx1 = np.minimum(idx0 + 1, len(_MAGMA_STOPS) - 1)
    frac = (scaled - idx0)[..., None]
    rgb = _MAGMA_STOPS[idx0] * (1.0 - frac) + _MAGMA_STOPS[idx1] * frac
    return np.clip(rgb, 0, 255).astype(np.uint8)


def vectorize_and_majority_vote(
    loc_bin: np.ndarray,
    dmg_prob_map: np.ndarray,
    loc_prob_map: np.ndarray,
    min_area: int = MIN_POLYGON_AREA_PIXELS,
) -> tuple[np.ndarray, list[dict[str, Any]]]:
    """Vectorize building footprints and perform probability-sum majority voting.

    Matches Notebook 07 Cell 8 (`vectorize_and_majority_vote`) exactly.
    """
    voted_mask = np.zeros_like(loc_bin, dtype=np.uint8)
    features: list[dict[str, Any]] = []

    for geom, val in rasterio.features.shapes(loc_bin, mask=(loc_bin > 0)):
        if val != 1:
            continue
        poly = shapely.geometry.shape(geom)
        if poly.area < min_area:
            continue
        poly_mask = (
            rasterio.features.rasterize(
                [poly],
                out_shape=loc_bin.shape,
                fill=0,
                default_value=1,
                dtype=np.uint8,
            )
            == 1
        )
        if not np.any(poly_mask):
            continue
        class_scores = dmg_prob_map[:, poly_mask].sum(axis=1)
        dmg_cls = int(np.argmax(class_scores) + 1)
        voted_mask[poly_mask] = dmg_cls

        centroid = poly.centroid
        minx, miny, maxx, maxy = poly.bounds
        features.append(
            {
                "type": "Feature",
                "geometry": geom,
                "properties": {
                    "building_id": len(features) + 1,
                    "damage_class": dmg_cls,
                    "damage_label": DAMAGE_LABELS[dmg_cls],
                    "loc_confidence": round(float(loc_prob_map[poly_mask].mean()), 4),
                    "area_pixels": round(float(poly.area), 1),
                    "centroid_px": [round(float(centroid.x), 1), round(float(centroid.y), 1)],
                    "bbox_px": [round(float(minx), 1), round(float(miny), 1), round(float(maxx), 1), round(float(maxy), 1)],
                },
            }
        )

    return voted_mask, features


def render_damage_overlay(post_rgb: np.ndarray, final_mask: np.ndarray) -> np.ndarray:
    """Render Notebook 07 Cell 12 alpha-blended damage overlay onto post-disaster imagery."""
    palette = np.array(
        [DAMAGE_COLORS_RGB[i] for i in range(5)],
        dtype=np.uint8,
    )
    color_mask = palette[final_mask]
    overlay = post_rgb.copy()
    fg = final_mask > 0
    overlay[fg] = (0.45 * post_rgb[fg] + 0.55 * color_mask[fg]).astype(np.uint8)
    return overlay


def compute_severity(damaged_percentage: float) -> str:
    if damaged_percentage >= 50.0:
        return "CATASTROPHIC"
    if damaged_percentage >= 25.0:
        return "HIGH"
    if damaged_percentage >= 10.0:
        return "MODERATE"
    return "LOW / MINIMAL"


def process_predictions(
    post_rgb: np.ndarray,
    loc_probs: np.ndarray,
    dmg_probs: np.ndarray,
    loc_threshold: float,
) -> PostprocessResult:
    """Threshold, vectorize, vote, compute scene statistics, and render output visualizations."""
    loc_mask = (loc_probs >= loc_threshold).astype(np.uint8)
    voted_mask, features = vectorize_and_majority_vote(
        loc_mask,
        dmg_probs,
        loc_probs,
        min_area=MIN_POLYGON_AREA_PIXELS,
    )

    counts = {lbl: 0 for lbl in DAMAGE_LABELS.values()}
    confidences: list[float] = []
    for feat in features:
        props = feat["properties"]
        counts[props["damage_label"]] += 1
        confidences.append(float(props["loc_confidence"]))

    total_buildings = len(features)
    no_damage = counts["no-damage"]
    minor_damage = counts["minor-damage"]
    major_damage = counts["major-damage"]
    destroyed = counts["destroyed"]
    damaged_buildings = total_buildings - no_damage
    damaged_percentage = round((damaged_buildings / total_buildings) * 100.0, 1) if total_buildings > 0 else 0.0
    mean_conf = round(float(np.mean(confidences)), 4) if confidences else 0.0
    severity = compute_severity(damaged_percentage)

    pixel_areas = {
        lbl: int((voted_mask == cid).sum())
        for cid, lbl in DAMAGE_LABELS.items()
    }

    overlay_rgb = render_damage_overlay(post_rgb, voted_mask)
    confidence_rgb = _apply_magma_lut(loc_probs)

    return PostprocessResult(
        final_mask=voted_mask,
        features=features,
        total_buildings=total_buildings,
        no_damage_count=no_damage,
        minor_damage_count=minor_damage,
        major_damage_count=major_damage,
        destroyed_count=destroyed,
        damaged_buildings=damaged_buildings,
        damaged_percentage=damaged_percentage,
        severity=severity,
        mean_loc_confidence=mean_conf,
        pixel_areas=pixel_areas,
        overlay_rgb=overlay_rgb,
        confidence_rgb=confidence_rgb,
    )


def save_rgb_png(rgb_arr: np.ndarray, out_path: Any) -> None:
    Image.fromarray(rgb_arr, mode="RGB").save(out_path, format="PNG")
