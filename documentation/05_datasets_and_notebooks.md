# Datasets & Notebooks Reference

## Included Sample Datasets (`datasets/`)
- `datasets/original/`:
  - `guatemala-volcano_00000001_pre_disaster.tif` (georeferenced GeoTIFF pre-disaster baseline)
  - `guatemala-volcano_00000001_post_disaster.tif` (georeferenced GeoTIFF post-disaster target)
  - `guatemala-volcano_00000002_post_disaster.tif`
- `datasets/processed/`:
  - `santa-rosa-wildfire_00000012_pre_disaster.png`
  - `santa-rosa-wildfire_00000012_post_disaster.png`

## Original Colab Training & Evaluation Notebooks (`notebooks/`)

All seven notebooks are preserved unmodified with their original outputs:

1. `01_dataset_understanding.ipynb` — Dataset structure and xView2 disaster class exploration.
2. `02_exploratory_data_analysis.ipynb` — Tile statistics, class imbalance analysis, and visualizations.
3. `03_data_preprocessing.ipynb` — Mask generation, RGB normalization, and split preparation.
4. `04_model_development.ipynb` — Dual-Head Siamese U-Net ResNet-34 and EfficientNet-B2 architectures.
5. `05_model_training.ipynb` — Loss functions, optimizers, learning rate schedules, and training loops.
6. `06_model_evaluation.ipynb` — Holdout test evaluation producing `results/metrics/*` JSON benchmarks.
7. `07_custom_inference_testing.ipynb` — 3-view TTA ensemble inference, polygon extraction, and GeoJSON output specification followed identically by `backend/inference.py`.

*Note: These notebooks retain Google Colab `/content/` mount paths inside their notebook cells for reproducibility in Colab; the local web application uses `backend/config.py` relative paths instead.*
