export type DamageLabel = 'no-damage' | 'minor-damage' | 'major-damage' | 'destroyed';

export interface BackboneStatus {
  name: string;
  label: string;
  weight: number;
  checkpoint_filename: string;
  checkpoint_present: boolean;
  loaded: boolean;
  epoch: number | null;
  best_score: number | null;
  error: string | null;
}

export interface HealthResponse {
  status: string;
  inference_ready: boolean;
  device: string;
  gpu_name: string | null;
  checkpoints: Record<
    string,
    {
      installed: boolean;
      loaded: boolean;
      filename: string;
    }
  >;
  message: string;
}

export interface ModelsStatusResponse {
  inference_ready: boolean;
  device: string;
  gpu_name: string | null;
  mixed_precision: boolean;
  ensemble_mode: string;
  tta_views: number;
  max_inference_dim: number;
  max_upload_mb: number;
  default_loc_threshold: number;
  models: Record<string, BackboneStatus>;
}

export interface AssessmentImages {
  pre: string;
  post: string;
  overlay: string;
  confidence: string;
}

export interface AssessmentRecord {
  id: string;
  event_name: string;
  disaster_type: string;
  created_at: string;
  status: string;
  loc_threshold: number;
  image_width: number;
  image_height: number;
  original_pre_size: [number, number];
  original_post_size: [number, number];
  dimension_mismatch: boolean;
  georeferenced: boolean;
  crs: string | null;
  bounds_wgs84: [[number, number], [number, number]] | null;
  total_buildings: number;
  no_damage_count: number;
  minor_damage_count: number;
  major_damage_count: number;
  destroyed_count: number;
  damaged_buildings: number;
  damaged_percentage: number;
  severity: string;
  mean_loc_confidence: number;
  pixel_areas: Record<DamageLabel, number>;
  inference_time_ms: number;
  model_version: string;
  images: AssessmentImages;
  geojson_url: string;
  report_url: string;
}

export interface GeoJsonGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

export interface BuildingProperties {
  building_id: number;
  damage_class: number;
  damage_label: DamageLabel;
  loc_confidence: number;
  area_pixels: number;
  centroid_px?: [number, number];
  bbox_px?: [number, number, number, number];
  pixel_geometry?: GeoJsonGeometry;
}

export interface BuildingFeature {
  type: 'Feature';
  geometry: GeoJsonGeometry;
  properties: BuildingProperties;
}

export interface GeoJsonMetadata {
  assessment_id: string;
  event_name: string;
  disaster_type: string;
  coordinate_space: 'EPSG:4326' | 'pixel';
  georeferenced: boolean;
  source_crs: string | null;
  image_width: number;
  image_height: number;
  bounds_wgs84: [[number, number], [number, number]] | null;
  center_wgs84: [number, number] | null;
  note: string;
}

export interface AssessmentGeoJson {
  type: 'FeatureCollection';
  metadata?: GeoJsonMetadata;
  features: BuildingFeature[];
}

export interface InferenceResponse {
  assessment: AssessmentRecord;
  geojson: AssessmentGeoJson;
}

export interface AssessmentListResponse {
  assessments: AssessmentRecord[];
  count: number;
}

export interface EpochPoint {
  epoch: number;
  train_loss: number | null;
  val_loss: number | null;
  loc_f1: number;
  fg_macro_f1: number;
  fg_miou: number;
  xview2_score: number;
  lr: number;
}

export interface BackboneTrainingHistory {
  best_epoch: number;
  best_score: number;
  epochs: EpochPoint[];
}

export interface PerClassMetricRow {
  Class: string;
  Accuracy: number;
  Precision: number;
  'Recall / Sensitivity': number;
  Specificity: number;
  'F1-Score': number;
  'Error Rate': number;
  Support: number;
}

export interface ModelComparisonRow {
  method: string;
  epochs: string;
  loc_f1: number;
  damage_macro_f1: number;
  destroyed_f1: number;
  minor_f1: number;
  xview2_score: number;
}

export interface BenchmarkResponse {
  source: string;
  test_tiles: number;
  buildings_analyzed: number;
  headline: {
    model: string;
    localization_f1: number;
    localization_iou: number;
    damage_macro_f1: number;
    damage_miou: number;
    xview2_score: number;
    destroyed_f1: number;
    minor_damage_f1: number;
  };
  model_comparison: ModelComparisonRow[];
  per_class_metrics: PerClassMetricRow[];
  multiclass_summary: Array<Record<string, string | number>>;
  ensemble_confusion_matrix: {
    classes: string[];
    matrix: number[][];
  };
  training_histories: {
    resnet34: BackboneTrainingHistory;
    efficientnet_b2: BackboneTrainingHistory;
  };
}

export interface UploadedImageState {
  file: File;
  url: string | null;
  name: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  isTiff: boolean;
}

/** Optional workspace metadata stored locally in browser localStorage keyed by assessment ID. */
export interface LocalAssessmentDossier {
  location?: string;
  country?: string;
  eventDate?: string;
  description?: string;
}

export interface OpenApiRouteItem {
  method: string;
  path: string;
  summary: string | null;
}

export interface OpenApiSummary {
  title: string;
  version: string;
  routes: OpenApiRouteItem[];
}
