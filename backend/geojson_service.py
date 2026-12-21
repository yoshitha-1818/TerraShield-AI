"""GeoJSON assembly and validation service."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from affine import Affine
from rasterio.warp import transform_geom

from preprocessing import GeoMetadata


def _transform_pixel_geom_to_wgs84(
    geom: dict[str, Any],
    src_crs: str,
    transform_values: list[float],
    scale_x: float,
    scale_y: float,
) -> dict[str, Any] | None:
    """Transform pixel-space geometry into WGS84 lon/lat when input GeoTIFF has georeferencing."""
    try:
        affine_orig = Affine(*transform_values)
        affine_inf = affine_orig * Affine.scale(scale_x, scale_y)

        def map_ring(coords: list[list[float]]) -> list[list[float]]:
            out = []
            for x, y in coords:
                gx, gy = affine_inf * (x, y)
                out.append([gx, gy])
            return out

        gtype = geom.get("type")
        coords = geom.get("coordinates")
        if gtype == "Polygon" and coords:
            mapped = {"type": "Polygon", "coordinates": [map_ring(ring) for ring in coords]}
        elif gtype == "MultiPolygon" and coords:
            mapped = {
                "type": "MultiPolygon",
                "coordinates": [[map_ring(ring) for ring in poly] for poly in coords],
            }
        else:
            return None

        return transform_geom(src_crs, "EPSG:4326", mapped, precision=7)
    except Exception:
        return None


def build_geojson_collection(
    features: list[dict[str, Any]],
    assessment_id: str,
    event_name: str,
    disaster_type: str,
    image_width: int,
    image_height: int,
    orig_width: int,
    orig_height: int,
    geo: GeoMetadata,
) -> dict[str, Any]:
    """Assemble validated GeoJSON FeatureCollection without fabricating geographic coords."""
    scale_x = orig_width / max(image_width, 1)
    scale_y = orig_height / max(image_height, 1)

    enriched_features: list[dict[str, Any]] = []
    for feat in features:
        geom = feat["geometry"]
        props = dict(feat["properties"])
        if geo.georeferenced and geo.crs and geo.transform_values:
            wgs84_geom = _transform_pixel_geom_to_wgs84(
                geom,
                geo.crs,
                geo.transform_values,
                scale_x=scale_x,
                scale_y=scale_y,
            )
            if wgs84_geom is not None:
                props["pixel_geometry"] = geom
                geom = wgs84_geom
        enriched_features.append(
            {
                "type": "Feature",
                "geometry": geom,
                "properties": props,
            }
        )

    return {
        "type": "FeatureCollection",
        "metadata": {
            "assessment_id": assessment_id,
            "event_name": event_name,
            "disaster_type": disaster_type,
            "coordinate_space": "EPSG:4326" if geo.georeferenced else "pixel",
            "georeferenced": geo.georeferenced,
            "source_crs": geo.crs,
            "image_width": image_width,
            "image_height": image_height,
            "bounds_wgs84": geo.bounds_wgs84,
            "center_wgs84": geo.center_wgs84,
            "note": (
                "Building polygons projected to WGS84 from uploaded GeoTIFF georeferencing."
                if geo.georeferenced
                else "Input imagery has no embedded geospatial CRS/affine transform; polygon coordinates are in pixel space (x: 0..width, y: 0..height top-down)."
            ),
        },
        "features": enriched_features,
    }


def save_geojson(geojson_obj: dict[str, Any], out_path: Path) -> None:
    if geojson_obj.get("type") != "FeatureCollection" or not isinstance(geojson_obj.get("features"), list):
        raise ValueError("Invalid GeoJSON FeatureCollection structure.")
    out_path.write_text(json.dumps(geojson_obj, indent=2), encoding="utf-8")


def load_validated_geojson(geojson_path: Path) -> dict[str, Any]:
    data = json.loads(geojson_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise ValueError("Stored GeoJSON artifact failed validation.")
    return data
