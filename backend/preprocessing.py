"""Image upload validation, GeoTIFF/RGB decoding, alignment, and tensor normalization."""
from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from PIL import Image, ImageOps
from rasterio.io import MemoryFile
from rasterio.warp import transform_bounds

from config import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    IMAGENET_MEAN,
    IMAGENET_STD,
    MAX_INFERENCE_DIM,
    MAX_UPLOAD_BYTES,
    MIN_IMAGE_DIM,
)


class ImageValidationError(ValueError):
    """Raised when an uploaded image fails format, size, or decoding checks."""

    def __init__(self, message: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass
class GeoMetadata:
    georeferenced: bool
    crs: str | None
    transform_values: list[float] | None
    bounds_wgs84: list[list[float]] | None  # [[south, west], [north, east]]
    center_wgs84: list[float] | None        # [lat, lon]


@dataclass
class PreparedPair:
    pre_rgb_np: np.ndarray
    post_rgb_np: np.ndarray
    pre_norm_chw: np.ndarray
    post_norm_chw: np.ndarray
    original_pre_size: tuple[int, int]
    original_post_size: tuple[int, int]
    inference_size: tuple[int, int]
    dimension_mismatch: bool
    geo: GeoMetadata


def _normalize_band_to_uint8(arr: np.ndarray) -> np.ndarray:
    """Convert arbitrary numeric satellite band array to uint8 [0, 255]."""
    if arr.dtype == np.uint8:
        return arr
    if np.issubdtype(arr.dtype, np.integer):
        arr_min = int(arr.min())
        arr_max = int(arr.max())
        if arr_min >= 0 and arr_max <= 255:
            return arr.astype(np.uint8)
    arr_f = arr.astype(np.float32)
    finite = np.isfinite(arr_f)
    if not np.any(finite):
        return np.zeros(arr.shape, dtype=np.uint8)
    lo = float(np.percentile(arr_f[finite], 1))
    hi = float(np.percentile(arr_f[finite], 99))
    if hi <= lo:
        hi = float(arr_f[finite].max())
        lo = float(arr_f[finite].min())
    if hi <= lo:
        return np.zeros(arr.shape, dtype=np.uint8)
    scaled = np.clip((arr_f - lo) / (hi - lo), 0.0, 1.0) * 255.0
    return scaled.astype(np.uint8)


def _decode_image_bytes(raw_bytes: bytes, filename: str, label: str) -> tuple[Image.Image, GeoMetadata]:
    if not raw_bytes:
        raise ImageValidationError(f"{label} image ({filename}) is empty.", status_code=422)
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        max_mb = MAX_UPLOAD_BYTES // (1024 * 1024)
        raise ImageValidationError(
            f"{label} image exceeds maximum upload size of {max_mb} MB.",
            status_code=413,
        )

    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError(
            f"Unsupported file format '{ext}' for {label} image. Upload PNG, JPG, JPEG, WebP, or TIFF/GeoTIFF.",
            status_code=415,
        )

    geo = GeoMetadata(
        georeferenced=False,
        crs=None,
        transform_values=None,
        bounds_wgs84=None,
        center_wgs84=None,
    )

    is_tiff = ext in {".tif", ".tiff"} or raw_bytes[:4] in (b"II*\x00", b"MM\x00*", b"II+\x00", b"MM\x00+")
    if is_tiff:
        try:
            with MemoryFile(raw_bytes) as memfile:
                with memfile.open() as ds:
                    if ds.width < MIN_IMAGE_DIM or ds.height < MIN_IMAGE_DIM:
                        raise ImageValidationError(
                            f"{label} image dimensions ({ds.width}x{ds.height}) are smaller than minimum {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM}px.",
                            status_code=422,
                        )
                    band_count = ds.count
                    if band_count >= 3:
                        bands = ds.read([1, 2, 3])
                    elif band_count == 1:
                        b1 = ds.read(1)
                        bands = np.stack([b1, b1, b1], axis=0)
                    else:
                        b1 = ds.read(1)
                        b2 = ds.read(2)
                        bands = np.stack([b1, b2, b2], axis=0)

                    rgb_hwc = np.stack([_normalize_band_to_uint8(bands[i]) for i in range(3)], axis=-1)
                    pil_img = Image.fromarray(rgb_hwc, mode="RGB")

                    if ds.crs is not None and ds.transform is not None and not ds.transform.is_identity:
                        try:
                            west, south, east, north = transform_bounds(
                                ds.crs,
                                "EPSG:4326",
                                *ds.bounds,
                                densify_pts=21,
                            )
                            if all(np.isfinite([west, south, east, north])) and (-180 <= west <= 180) and (-90 <= south <= 90):
                                geo = GeoMetadata(
                                    georeferenced=True,
                                    crs=str(ds.crs),
                                    transform_values=list(ds.transform)[:6],
                                    bounds_wgs84=[[float(south), float(west)], [float(north), float(east)]],
                                    center_wgs84=[float((south + north) / 2.0), float((west + east) / 2.0)],
                                )
                        except Exception:
                            # Keep georeferenced=False if CRS transform cannot be resolved cleanly.
                            pass
                    return pil_img, geo
        except ImageValidationError:
            raise
        except Exception:
            # Fall back to Pillow for non-GeoTIFF TIFF files if needed.
            pass

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            img_oriented = ImageOps.exif_transpose(img)
            rgb = img_oriented.convert("RGB")
    except Exception as exc:
        raise ImageValidationError(
            f"{label} image could not be decoded as a valid PNG, JPEG, WebP, or TIFF file.",
            status_code=422,
        ) from exc

    w, h = rgb.size
    if w < MIN_IMAGE_DIM or h < MIN_IMAGE_DIM:
        raise ImageValidationError(
            f"{label} image dimensions ({w}x{h}) are smaller than minimum {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM}px.",
            status_code=422,
        )
    return rgb, geo


def validate_upload_metadata(filename: str | None, content_type: str | None, label: str) -> None:
    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError(
            f"Unsupported extension '{ext}' for {label} image. Accepted formats: PNG, JPG, JPEG, WebP, TIF, TIFF.",
            status_code=415,
        )
    if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES:
        # Allow if extension is explicitly valid TIFF/PNG/JPEG, reject unrelated MIME types like text/plain or application/pdf.
        if not (ext in ALLOWED_EXTENSIONS and content_type.lower().startswith("image/")):
            raise ImageValidationError(
                f"Unsupported media type '{content_type}' for {label} image.",
                status_code=415,
            )


def prepare_image_pair(
    pre_bytes: bytes,
    post_bytes: bytes,
    pre_filename: str,
    post_filename: str,
) -> PreparedPair:
    """Decode, align, VRAM-protect (max 1024px), and ImageNet-normalize an image pair."""
    pre_pil, pre_geo = _decode_image_bytes(pre_bytes, pre_filename, "Pre-disaster")
    post_pil, post_geo = _decode_image_bytes(post_bytes, post_filename, "Post-disaster")

    orig_pre_w, orig_pre_h = pre_pil.size
    orig_post_w, orig_post_h = post_pil.size
    dimension_mismatch = (orig_pre_w, orig_pre_h) != (orig_post_w, orig_post_h)

    if dimension_mismatch:
        post_pil = post_pil.resize((orig_pre_w, orig_pre_h), Image.Resampling.BILINEAR)

    scale = min(1.0, MAX_INFERENCE_DIM / max(orig_pre_w, orig_pre_h))
    if scale < 1.0:
        inf_w = max(MIN_IMAGE_DIM, int(round(orig_pre_w * scale)))
        inf_h = max(MIN_IMAGE_DIM, int(round(orig_pre_h * scale)))
        pre_inf = pre_pil.resize((inf_w, inf_h), Image.Resampling.BILINEAR)
        post_inf = post_pil.resize((inf_w, inf_h), Image.Resampling.BILINEAR)
    else:
        inf_w, inf_h = orig_pre_w, orig_pre_h
        pre_inf = pre_pil
        post_inf = post_pil

    pre_np = np.array(pre_inf, dtype=np.uint8)
    post_np = np.array(post_inf, dtype=np.uint8)

    mean = np.array(IMAGENET_MEAN, dtype=np.float32)
    std = np.array(IMAGENET_STD, dtype=np.float32)
    pre_norm = ((pre_np.astype(np.float32) / 255.0 - mean) / std).transpose(2, 0, 1)
    post_norm = ((post_np.astype(np.float32) / 255.0 - mean) / std).transpose(2, 0, 1)

    geo = pre_geo if pre_geo.georeferenced else post_geo

    return PreparedPair(
        pre_rgb_np=pre_np,
        post_rgb_np=post_np,
        pre_norm_chw=np.ascontiguousarray(pre_norm, dtype=np.float32),
        post_norm_chw=np.ascontiguousarray(post_norm, dtype=np.float32),
        original_pre_size=(orig_pre_w, orig_pre_h),
        original_post_size=(orig_post_w, orig_post_h),
        inference_size=(inf_w, inf_h),
        dimension_mismatch=dimension_mismatch,
        geo=geo,
    )
