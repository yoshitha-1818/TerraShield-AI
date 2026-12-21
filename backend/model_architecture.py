"""Dual-Head Siamese U-Net model architecture and checkpoint loader.

Preserves the exact architecture, layer names, and 3-view TTA inference behavior
from Notebooks 05, 06, and 07.
"""
from __future__ import annotations

import logging
import pickle
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torchvision.models import efficientnet_b2, resnet34

logger = logging.getLogger("terrashield.model")


class _DummyPandasObject:
    """Placeholder for unpickling pandas metadata stored inside legacy checkpoints."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        pass

    def __setstate__(self, state: Any) -> None:
        self.__dict__["_state"] = state


class _CompatPickleModule:
    """Fallback pickle module allowing checkpoints with legacy pandas objects to load safely."""

    UnpicklingError = pickle.UnpicklingError

    class Unpickler(pickle.Unpickler):
        def find_class(self, module: str, name: str) -> Any:
            if module.startswith("pandas"):
                return _DummyPandasObject
            return super().find_class(module, name)

    @staticmethod
    def load(file_obj: Any, **kwargs: Any) -> Any:
        return _CompatPickleModule.Unpickler(file_obj, **kwargs).load()


def safe_torch_load(checkpoint_path: Path, device: torch.device) -> dict[str, Any]:
    """Load a PyTorch checkpoint with compatibility fallback for pickled metadata."""
    try:
        loaded = torch.load(checkpoint_path, map_location=device, weights_only=True)
    except Exception:
        try:
            loaded = torch.load(checkpoint_path, map_location=device, weights_only=False)
        except Exception as exc:
            logger.info(
                "Using compatibility unpickler for checkpoint %s (%s)",
                checkpoint_path.name,
                type(exc).__name__,
            )
            loaded = torch.load(
                checkpoint_path,
                map_location=device,
                weights_only=False,
                pickle_module=_CompatPickleModule,
            )
    if not isinstance(loaded, dict):
        raise ValueError(f"Checkpoint {checkpoint_path.name} did not deserialize to a dictionary.")
    return loaded


class FeatureFusion(nn.Module):
    """Multi-scale difference fusion block: [pre, post, |post - pre|]."""

    def __init__(self, in_channels: int, out_channels: int) -> None:
        super().__init__()
        self.projection = nn.Sequential(
            nn.Conv2d(in_channels * 3, out_channels, kernel_size=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True),
        )

    def forward(self, pre_features: torch.Tensor, post_features: torch.Tensor) -> torch.Tensor:
        diff = torch.abs(post_features - pre_features)
        fused = torch.cat([pre_features, post_features, diff], dim=1)
        return self.projection(fused)


class DecoderBlock(nn.Module):
    """U-Net upsampling decoder block with bilinear interpolation and skip concatenation."""

    def __init__(self, in_channels: int, skip_channels: int, out_channels: int) -> None:
        super().__init__()
        self.conv1 = nn.Conv2d(in_channels + skip_channels, out_channels, kernel_size=3, padding=1, bias=False)
        self.norm1 = nn.BatchNorm2d(out_channels)
        self.conv2 = nn.Conv2d(out_channels, out_channels, kernel_size=3, padding=1, bias=False)
        self.norm2 = nn.BatchNorm2d(out_channels)
        self.relu = nn.ReLU(inplace=True)

    def forward(self, x: torch.Tensor, skip: torch.Tensor) -> torch.Tensor:
        x = F.interpolate(x, size=skip.shape[-2:], mode="bilinear", align_corners=False)
        x = torch.cat([x, skip], dim=1)
        x = self.relu(self.norm1(self.conv1(x)))
        x = self.relu(self.norm2(self.conv2(x)))
        return x


class DualHeadSiameseUNet(nn.Module):
    """Dual-Head Siamese U-Net matching the trained ResNet-34 and EfficientNet-B2 checkpoints."""

    def __init__(self, backbone: str = "resnet34") -> None:
        super().__init__()
        self.backbone_name = backbone.lower()
        if self.backbone_name == "resnet34":
            res = resnet34(weights=None)
            self.stem = nn.Sequential(res.conv1, res.bn1, res.relu)
            self.maxpool = res.maxpool
            self.layer1, self.layer2, self.layer3, self.layer4 = (
                res.layer1,
                res.layer2,
                res.layer3,
                res.layer4,
            )
            self.fuse_stem = FeatureFusion(64, 32)
            self.fuse1 = FeatureFusion(64, 32)
            self.fuse2 = FeatureFusion(128, 64)
            self.fuse3 = FeatureFusion(256, 128)
            self.fuse4 = FeatureFusion(512, 256)

            self.loc_dec4 = DecoderBlock(512, 256, 128)
            self.loc_dec3 = DecoderBlock(128, 128, 64)
            self.loc_dec2 = DecoderBlock(64, 64, 32)
            self.loc_dec1 = DecoderBlock(32, 64, 32)

            self.dmg_dec4 = DecoderBlock(256, 128, 128)
            self.dmg_dec3 = DecoderBlock(128, 64, 64)
            self.dmg_dec2 = DecoderBlock(64, 32, 32)
            self.dmg_dec1 = DecoderBlock(32, 32, 32)
        elif self.backbone_name == "efficientnet_b2":
            eff = efficientnet_b2(weights=None)
            self.eff_stage0 = eff.features[0:2]
            self.eff_stage1 = eff.features[2:3]
            self.eff_stage2 = eff.features[3:4]
            self.eff_stage3 = eff.features[4:6]
            self.eff_stage4 = eff.features[6:9]

            self.fuse_stem = FeatureFusion(16, 16)
            self.fuse1 = FeatureFusion(24, 24)
            self.fuse2 = FeatureFusion(48, 48)
            self.fuse3 = FeatureFusion(120, 64)
            self.fuse4 = FeatureFusion(1408, 256)

            self.loc_dec4 = DecoderBlock(1408, 120, 128)
            self.loc_dec3 = DecoderBlock(128, 48, 64)
            self.loc_dec2 = DecoderBlock(64, 24, 32)
            self.loc_dec1 = DecoderBlock(32, 16, 32)

            self.dmg_dec4 = DecoderBlock(256, 64, 128)
            self.dmg_dec3 = DecoderBlock(128, 48, 64)
            self.dmg_dec2 = DecoderBlock(64, 24, 32)
            self.dmg_dec1 = DecoderBlock(32, 16, 32)
        else:
            raise ValueError(f"Unsupported backbone: {backbone}")

        self.loc_head = nn.Sequential(
            nn.Conv2d(32, 16, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(16, 1, kernel_size=1),
        )
        self.damage_head = nn.Sequential(
            nn.Conv2d(32, 32, kernel_size=3, padding=1),
            nn.ReLU(inplace=True),
            nn.Conv2d(32, 4, kernel_size=1),
        )

    def extract_features(self, x: torch.Tensor) -> tuple[torch.Tensor, ...]:
        if self.backbone_name == "resnet34":
            stem = self.stem(x)
            f1 = self.layer1(self.maxpool(stem))
            f2 = self.layer2(f1)
            f3 = self.layer3(f2)
            return stem, f1, f2, f3, self.layer4(f3)
        e0 = self.eff_stage0(x)
        e1 = self.eff_stage1(e0)
        e2 = self.eff_stage2(e1)
        e3 = self.eff_stage3(e2)
        return e0, e1, e2, e3, self.eff_stage4(e3)

    def forward(self, pre_image: torch.Tensor, post_image: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        p0, p1, p2, p3, p4 = self.extract_features(pre_image)
        q0, q1, q2, q3, q4 = self.extract_features(post_image)

        lx = self.loc_dec1(self.loc_dec2(self.loc_dec3(self.loc_dec4(p4, p3), p2), p1), p0)
        loc_logits = self.loc_head(
            F.interpolate(lx, size=pre_image.shape[-2:], mode="bilinear", align_corners=False)
        )

        dx = self.dmg_dec1(
            self.dmg_dec2(
                self.dmg_dec3(
                    self.dmg_dec4(self.fuse4(p4, q4), self.fuse3(p3, q3)),
                    self.fuse2(p2, q2),
                ),
                self.fuse1(p1, q1),
            ),
            self.fuse_stem(p0, q0),
        )
        dmg_logits = self.damage_head(
            F.interpolate(dx, size=post_image.shape[-2:], mode="bilinear", align_corners=False)
        )
        return loc_logits, dmg_logits

    @torch.no_grad()
    def predict_tta(
        self, pre_image: torch.Tensor, post_image: torch.Tensor
    ) -> tuple[torch.Tensor, torch.Tensor]:
        """Run 3-view Test-Time Augmentation (original, horizontal flip, vertical flip)."""
        l1, d1 = self.forward(pre_image, post_image)
        loc_p = torch.sigmoid(l1)
        dmg_p = torch.softmax(d1, dim=1)

        l2, d2 = self.forward(torch.flip(pre_image, [3]), torch.flip(post_image, [3]))
        loc_p = loc_p + torch.flip(torch.sigmoid(l2), [3])
        dmg_p = dmg_p + torch.flip(torch.softmax(d2, dim=1), [3])

        l3, d3 = self.forward(torch.flip(pre_image, [2]), torch.flip(post_image, [2]))
        loc_p = loc_p + torch.flip(torch.sigmoid(l3), [2])
        dmg_p = dmg_p + torch.flip(torch.softmax(d3, dim=1), [2])

        return (loc_p / 3.0).squeeze(1), dmg_p / 3.0


class EnsembleDualHeadPredictor:
    """Weighted ensemble predictor blending ResNet-34 (45%) and EfficientNet-B2 (55%)."""

    def __init__(self, models: list[DualHeadSiameseUNet], weights: list[float], device: torch.device) -> None:
        if len(models) != len(weights) or not models:
            raise ValueError("Ensemble requires matching non-empty models and weights.")
        self.models = models
        self.weights = weights
        self.device = device
        self.use_amp = device.type == "cuda"

    @torch.no_grad()
    def predict(self, pre_t: torch.Tensor, post_t: torch.Tensor) -> tuple[np.ndarray, np.ndarray]:
        avg_loc = None
        avg_dmg = None
        for model, weight in zip(self.models, self.weights):
            if self.use_amp:
                with torch.amp.autocast(device_type="cuda", enabled=True, dtype=torch.float16):
                    loc_p, dmg_p = model.predict_tta(pre_t, post_t)
            else:
                loc_p, dmg_p = model.predict_tta(pre_t, post_t)
            avg_loc = loc_p * weight if avg_loc is None else avg_loc + loc_p * weight
            avg_dmg = dmg_p * weight if avg_dmg is None else avg_dmg + dmg_p * weight

        return avg_loc[0].float().cpu().numpy(), avg_dmg[0].float().cpu().numpy()
