# AI Model Architecture & Inference Pipeline

## Dual-Head Siamese U-Net Ensemble

TerraShield AI runs a weighted two-backbone ensemble designed for paired pre- and post-disaster satellite tiles:

1. **Backbone 1 — ResNet-34 Dual-Head Siamese U-Net**
   - Checkpoint: `backend/checkpoints/dual_head_siamese_best.pth`
   - Ensemble Weight: **45%** (`0.45`)
2. **Backbone 2 — EfficientNet-B2 Dual-Head Siamese U-Net**
   - Checkpoint: `backend/checkpoints/dual_head_efficientnet_b2_best.pth`
   - Ensemble Weight: **55%** (`0.55`)

Each model processes both the pre-disaster and post-disaster RGB images through shared-weight encoders, fuses multi-scale temporal feature maps, and decodes through two task heads:
- **Localization Head:** Binary building footprint probability map.
- **Damage Classification Head:** 4-class structural severity probabilities.

## Preserved Notebook Inference Pipeline

Matching `notebooks/07_custom_inference_testing.ipynb`:
1. Decode pre/post raster imagery (`PNG`, `JPG`, `JPEG`, `WebP`, or `GeoTIFF` via `rasterio`).
2. Convert imagery cleanly to RGB uint8 and record source CRS/WGS84 affine bounds if georeferenced.
3. Align differing pre/post dimensions bilinearly and clamp max dimension to `1024 px` for memory safety.
4. Normalize tensors with ImageNet statistics (`mean = [0.485, 0.456, 0.406]`, `std = [0.229, 0.224, 0.225]`).
5. Run **3-view Test-Time Augmentation (TTA)**: Original, Horizontal Flip, and Vertical Flip.
6. Combine localization and classification probabilities (`0.45 * ResNet-34 + 0.55 * EfficientNet-B2`).
7. Apply configurable localization threshold (default `0.35`, range `0.05`–`0.95`).
8. Extract connected building polygons, remove noise below `15 px²`, and assign polygon damage class via probability-weighted voting across classes `1`–`4`:
   - `1`: No Damage
   - `2`: Minor Damage
   - `3`: Major Damage
   - `4`: Destroyed

## Historical Holdout Benchmark Metrics

Reported by `GET /api/benchmark` across **933 untouched xView2 test tiles** (`12,486` analyzed buildings):
- Localization F1: **84.87%**
- Damage Macro F1: **67.16%**
- Damage mIoU: **51.79%**
- xView2 Score: **72.47%**
- Destroyed F1: **72.09%**
- Minor Damage F1: **48.10%**
