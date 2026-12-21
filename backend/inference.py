"""Model management and end-to-end AI inference service."""
from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import torch

from config import (
    EFFNET_B2_CHECKPOINT_PATH,
    ENSEMBLE_WEIGHTS,
    MAX_INFERENCE_DIM,
    RESNET34_CHECKPOINT_PATH,
)
from model_architecture import (
    DualHeadSiameseUNet,
    EnsembleDualHeadPredictor,
    safe_torch_load,
)
from postprocessing import PostprocessResult, process_predictions
from preprocessing import PreparedPair, prepare_image_pair

logger = logging.getLogger("terrashield.inference")


@dataclass
class BackboneStatus:
    name: str
    label: str
    weight: float
    checkpoint_filename: str
    checkpoint_present: bool
    loaded: bool
    epoch: int | None = None
    best_score: float | None = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "label": self.label,
            "weight": self.weight,
            "checkpoint_filename": self.checkpoint_filename,
            "checkpoint_present": self.checkpoint_present,
            "loaded": self.loaded,
            "epoch": self.epoch,
            "best_score": round(self.best_score, 4) if self.best_score is not None else None,
            "error": self.error,
        }


class InferenceUnavailableError(RuntimeError):
    """Raised when required model checkpoints are missing or invalid."""


class InferenceService:
    """Thread-safe Dual-Head Siamese U-Net Ensemble inference manager."""

    def __init__(self, auto_load: bool = True) -> None:
        self._lock = threading.Lock()
        self._initialized = False
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.use_amp = self.device.type == "cuda"
        self.predictor: EnsembleDualHeadPredictor | None = None
        self.statuses: dict[str, BackboneStatus] = {}
        if auto_load:
            self.load_models()

    def _load_single_backbone(
        self,
        backbone_key: str,
        label: str,
        checkpoint_path: Path,
        weight: float,
    ) -> tuple[DualHeadSiameseUNet | None, BackboneStatus]:
        present = checkpoint_path.exists() and checkpoint_path.is_file()
        status = BackboneStatus(
            name=backbone_key,
            label=label,
            weight=weight,
            checkpoint_filename=checkpoint_path.name,
            checkpoint_present=present,
            loaded=False,
        )
        if not present:
            status.error = f"Checkpoint file '{checkpoint_path.name}' is not installed."
            return None, status

        try:
            ckpt = safe_torch_load(checkpoint_path, self.device)
            state_dict = ckpt.get("model_state_dict", ckpt)
            if not isinstance(state_dict, dict):
                raise ValueError("Checkpoint does not contain a valid state dictionary.")

            model = DualHeadSiameseUNet(backbone=backbone_key).to(self.device)
            model.load_state_dict(state_dict, strict=True)
            model.eval()

            status.loaded = True
            if isinstance(ckpt.get("epoch"), int):
                status.epoch = ckpt["epoch"]
            if isinstance(ckpt.get("best_score"), (int, float)):
                status.best_score = float(ckpt["best_score"])
            logger.info(
                "Loaded %s checkpoint (%s) on %s (epoch=%s, best_score=%s)",
                label,
                checkpoint_path.name,
                self.device,
                status.epoch,
                status.best_score,
            )
            return model, status
        except Exception as exc:
            logger.exception("Failed to load %s checkpoint %s", label, checkpoint_path.name)
            status.error = f"Failed to load checkpoint weights ({type(exc).__name__})."
            return None, status

    def load_models(self) -> None:
        with self._lock:
            res_model, res_status = self._load_single_backbone(
                "resnet34",
                "ResNet-34 Dual-Head Siamese U-Net",
                RESNET34_CHECKPOINT_PATH,
                ENSEMBLE_WEIGHTS["resnet34"],
            )
            eff_model, eff_status = self._load_single_backbone(
                "efficientnet_b2",
                "EfficientNet-B2 Dual-Head Siamese U-Net",
                EFFNET_B2_CHECKPOINT_PATH,
                ENSEMBLE_WEIGHTS["efficientnet_b2"],
            )
            self.statuses = {
                "resnet34": res_status,
                "efficientnet_b2": eff_status,
            }
            if res_model is not None and eff_model is not None:
                self.predictor = EnsembleDualHeadPredictor(
                    models=[res_model, eff_model],
                    weights=[ENSEMBLE_WEIGHTS["resnet34"], ENSEMBLE_WEIGHTS["efficientnet_b2"]],
                    device=self.device,
                )
            else:
                self.predictor = None
            self._initialized = True

    def ensure_loaded(self) -> None:
        """Load checkpoints once on demand if deferred at import time."""
        if not self._initialized:
            self.load_models()

    @property
    def is_ready(self) -> bool:
        return self.predictor is not None

    def get_status(self) -> dict[str, Any]:
        self.ensure_loaded()
        gpu_name = torch.cuda.get_device_name(0) if torch.cuda.is_available() else None
        return {
            "inference_ready": self.is_ready,
            "device": self.device.type,
            "gpu_name": gpu_name,
            "mixed_precision": self.use_amp,
            "ensemble_mode": "ResNet-34 (45%) + EfficientNet-B2 (55%)",
            "tta_views": 3,
            "max_inference_dim": MAX_INFERENCE_DIM,
            "models": {k: v.to_dict() for k, v in self.statuses.items()},
        }

    def run_pair_inference(
        self,
        pre_bytes: bytes,
        post_bytes: bytes,
        pre_filename: str,
        post_filename: str,
        loc_threshold: float,
    ) -> tuple[PreparedPair, PostprocessResult, int]:
        """Run full preprocessing -> 3-view TTA ensemble -> polygon majority voting."""
        self.ensure_loaded()
        if not self.is_ready or self.predictor is None:
            missing = [
                st.checkpoint_filename
                for st in self.statuses.values()
                if not st.loaded
            ]
            raise InferenceUnavailableError(
                f"Inference engine offline: missing or invalid checkpoint(s): {', '.join(missing)}."
            )

        t0 = time.perf_counter()
        prepared = prepare_image_pair(pre_bytes, post_bytes, pre_filename, post_filename)

        with self._lock:
            if self.predictor is None:
                raise InferenceUnavailableError("Inference engine is not initialized.")
            pre_t = torch.from_numpy(prepared.pre_norm_chw).unsqueeze(0).to(self.device)
            post_t = torch.from_numpy(prepared.post_norm_chw).unsqueeze(0).to(self.device)
            try:
                loc_probs, dmg_probs = self.predictor.predict(pre_t, post_t)
            finally:
                del pre_t, post_t
                if self.device.type == "cuda":
                    torch.cuda.empty_cache()

        postprocess = process_predictions(
            post_rgb=prepared.post_rgb_np,
            loc_probs=loc_probs,
            dmg_probs=dmg_probs,
            loc_threshold=loc_threshold,
        )
        elapsed_ms = int(round((time.perf_counter() - t0) * 1000))
        return prepared, postprocess, elapsed_ms
