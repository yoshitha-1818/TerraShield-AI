import React, { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  Cpu,
  Download,
  FileImage,
  Map as MapIcon,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SatelliteComparisonViewer } from '../components/comparison/SatelliteComparisonViewer';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  ProgressBar,
  Select,
  Textarea,
} from '../components/ui/primitives';
import {
  DAMAGE_META,
  DAMAGE_TIERS,
  DISASTER_CATEGORIES,
  formatBytes,
  saveLocalDossier,
  severityVariant,
} from '../constants/damage';
import { useModelsStatusQuery, useRunInferenceMutation } from '../hooks/useTerraShieldQueries';
import { cn } from '../lib/utils';
import { downloadBinaryArtifact, resolveApiUrl } from '../services/api';
import type { InferenceResponse, UploadedImageState } from '../types/api';

const VALID_EXTS = ['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.webp'];

const STEPS = [
  { id: 1, title: 'Details', sub: 'Event dossier' },
  { id: 2, title: 'Upload Imagery', sub: 'Pre & post TIFF/RGB' },
  { id: 3, title: 'Image Comparison', sub: 'Slider & zoom' },
  { id: 4, title: 'AI Assessment', sub: 'Run PyTorch ensemble' },
  { id: 5, title: 'Results', sub: 'Polygons & GeoJSON' },
] as const;

function readImageDimensions(
  file: File
): Promise<{ width: number | null; height: number | null; url: string | null; isTiff: boolean }> {
  const lower = file.name.toLowerCase();
  const isTiff = lower.endsWith('.tif') || lower.endsWith('.tiff');
  if (isTiff) {
    return Promise.resolve({ width: null, height: null, url: null, isTiff: true });
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight, url, isTiff: false });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`'${file.name}' could not be decoded as a valid browser image.`));
    };
    img.src = url;
  });
}

export function NewAssessmentPage() {
  const navigate = useNavigate();
  const modelsQuery = useModelsStatusQuery();
  const inferMutation = useRunInferenceMutation();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  const [eventName, setEventName] = useState('');
  const [disasterType, setDisasterType] = useState('wildfire');
  const [locationName, setLocationName] = useState('');
  const [country, setCountry] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [description, setDescription] = useState('');
  const [threshold, setThreshold] = useState(0.35);

  const [pre, setPre] = useState<UploadedImageState | null>(null);
  const [post, setPost] = useState<UploadedImageState | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [uploadPct, setUploadPct] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [result, setResult] = useState<InferenceResponse | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const modelStatus = modelsQuery.data;
  const maxUploadMb = modelStatus?.max_upload_mb ?? 50;
  const maxUploadBytes = maxUploadMb * 1024 * 1024;
  const engineReady = Boolean(modelStatus?.inference_ready);

  useEffect(() => {
    return () => {
      if (pre?.url) URL.revokeObjectURL(pre.url);
      if (post?.url) URL.revokeObjectURL(post.url);
    };
  }, [pre, post]);

  const handleFileSelected = async (
    file: File | null | undefined,
    which: 'pre' | 'post'
  ) => {
    if (!file) return;
    setValidationError(null);

    const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
    if (!VALID_EXTS.includes(ext)) {
      setValidationError(
        `Unsupported format '${file.name}'. Upload PNG, JPG, JPEG, WebP, or TIFF/GeoTIFF.`
      );
      return;
    }
    if (file.size === 0) {
      setValidationError(`File '${file.name}' is empty (0 bytes).`);
      return;
    }
    if (file.size > maxUploadBytes) {
      setValidationError(
        `File '${file.name}' (${formatBytes(file.size)}) exceeds the ${maxUploadMb} MB backend limit.`
      );
      return;
    }

    try {
      const meta = await readImageDimensions(file);
      if (meta.width !== null && meta.height !== null && (meta.width < 32 || meta.height < 32)) {
        if (meta.url) URL.revokeObjectURL(meta.url);
        setValidationError(
          `Image '${file.name}' (${meta.width}×${meta.height} px) is smaller than the minimum 32×32 px requirement.`
        );
        return;
      }

      const next: UploadedImageState = {
        file,
        url: meta.url,
        name: file.name,
        sizeBytes: file.size,
        width: meta.width,
        height: meta.height,
        isTiff: meta.isTiff,
      };

      if (which === 'pre') {
        if (pre?.url) URL.revokeObjectURL(pre.url);
        setPre(next);
        if (!eventName.trim()) {
          const guessed = file.name
            .replace(/\.[^.]+$/, '')
            .replace(/_pre_disaster$/i, '')
            .replace(/[_-]+/g, ' ')
            .trim();
          if (guessed) setEventName(guessed);
        }
      } else {
        if (post?.url) URL.revokeObjectURL(post.url);
        setPost(next);
      }
      setResult(null);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to read image.');
    }
  };

  const clearImage = (which: 'pre' | 'post') => {
    setValidationError(null);
    if (which === 'pre') {
      if (pre?.url) URL.revokeObjectURL(pre.url);
      setPre(null);
    } else {
      if (post?.url) URL.revokeObjectURL(post.url);
      setPost(null);
    }
    setResult(null);
  };

  const validateStep1 = () => {
    setValidationError(null);
    if (!eventName.trim()) {
      setValidationError('Please enter an assessment event name before proceeding.');
      return false;
    }
    if (Number.isNaN(threshold) || threshold < 0.05 || threshold > 0.95) {
      setValidationError('Localization threshold must be between 0.05 and 0.95.');
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    setValidationError(null);
    if (!pre || !post) {
      setValidationError('Both pre-disaster and post-disaster satellite images are required.');
      return false;
    }
    return true;
  };

  const handleRunAssessment = async () => {
    if (!validateStep1() || !validateStep2() || !pre || !post) return;
    setValidationError(null);
    setUploadPct(0);
    setStageLabel('Uploading pre-disaster & post-disaster imagery to FastAPI...');

    const composedEventName =
      locationName.trim() && !eventName.toLowerCase().includes(locationName.trim().toLowerCase())
        ? `${eventName.trim()} — ${locationName.trim()}`
        : eventName.trim();

    try {
      const response = await inferMutation.mutateAsync({
        preFile: pre.file,
        postFile: post.file,
        eventName: composedEventName.slice(0, 120),
        disasterType,
        threshold,
        onUploadProgress: (pct) => {
          setUploadPct(pct);
          if (pct >= 100) {
            setStageLabel(
              'Running Dual-Head Siamese U-Net ensemble (ResNet-34 45% + EfficientNet-B2 55%, 3-view TTA) & polygon majority voting...'
            );
          }
        },
      });

      saveLocalDossier(response.assessment.id, {
        location: locationName.trim() || undefined,
        country: country.trim() || undefined,
        eventDate: eventDate || undefined,
        description: description.trim() || undefined,
      });

      setResult(response);
      setStep(5);
    } catch {
      // Error surfaced cleanly via inferMutation.error
    } finally {
      setStageLabel('');
    }
  };

  const handleDownloadGeoJson = async () => {
    if (!result) return;
    setExportError(null);
    try {
      await downloadBinaryArtifact(
        `${result.assessment.geojson_url}?download=true`,
        `${result.assessment.id}.geojson`
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'GeoJSON download failed.');
    }
  };

  const thresholdPct = Math.round(((threshold - 0.05) / (0.95 - 0.05)) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2563A6]">
            5-Stage Inference Pipeline
          </div>
          <h1 className="text-2xl font-extrabold text-[#174A73]">New Disaster Assessment</h1>
          <p className="text-sm text-[#718078]">
            Submit paired satellite imagery to the local PyTorch Dual-Head Siamese U-Net backend.
          </p>
        </div>

        <Badge variant={engineReady ? 'emerald' : 'warning'}>
          <Cpu size={13} />
          {engineReady
            ? `Ensemble Ready (${modelStatus?.device.toUpperCase()})`
            : 'Inference Engine Offline'}
        </Badge>
      </div>

      {/* Balanced Blue + Green Stepper */}
      <div className="grid gap-2.5 sm:grid-cols-5">
        {STEPS.map((s) => {
          const isCurrent = step === s.id;
          const isCompleted = step > s.id;
          const canJump =
            s.id === 1 ||
            s.id === 2 ||
            (s.id === 3 && Boolean(pre && post)) ||
            (s.id === 4 && Boolean(pre && post && eventName.trim())) ||
            (s.id === 5 && Boolean(result));

          return (
            <button
              key={s.id}
              type="button"
              disabled={!canJump || inferMutation.isPending}
              onClick={() => {
                setValidationError(null);
                setStep(s.id);
              }}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 text-left transition-all',
                isCurrent
                  ? 'border-[#2563A6] bg-[#EAF4FC] shadow-xs'
                  : isCompleted
                    ? 'border-[#8BBFA5] bg-[#E8F4EC] hover:border-[#276749]'
                    : 'border-[#DFE7E3] bg-[#FFFFFF]',
                !canJump && 'cursor-not-allowed opacity-55'
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                  isCurrent
                    ? 'bg-[#2563A6] text-[#FFFFFF]'
                    : isCompleted
                      ? 'bg-[#276749] text-[#FFFFFF]'
                      : 'border border-[#DFE7E3] bg-[#E9EEEC] text-[#718078]'
                )}
              >
                {isCompleted ? <CheckCircle2 size={14} /> : s.id}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-[#174A73]">{s.title}</div>
                <div className="truncate text-[10px] text-[#718078]">{s.sub}</div>
              </div>
            </button>
          );
        })}
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3.5 text-xs text-[#9E2A27]"
        >
          <AlertTriangle size={16} className="shrink-0 text-[#D9534F]" />
          <span>{validationError}</span>
        </div>
      )}

      {/* STEP 1: Clean White Form */}
      {step === 1 && (
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Step 1 · Assessment Details</CardTitle>
              <CardDescription>
                Configure disaster metadata. Event name, disaster type, and localization threshold are
                validated and stored by FastAPI; location, country, date, and description are saved
                in your local workspace dossier.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5 text-xs font-semibold text-[#263A36]">
                <span>Assessment name *</span>
                <Input
                  placeholder="e.g. Guatemala Volcano Sector 01"
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                />
              </label>

              <label className="space-y-1.5 text-xs font-semibold text-[#263A36]">
                <span>Disaster type *</span>
                <Select
                  value={disasterType}
                  onChange={(e) => setDisasterType(e.target.value)}
                >
                  {DISASTER_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </Select>
              </label>

              <label className="space-y-1.5 text-xs font-semibold text-[#263A36]">
                <span>Location / Sector (optional)</span>
                <Input
                  placeholder="e.g. San Miguel Los Lotes"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-semibold text-[#263A36]">
                  <span>Country (optional)</span>
                  <Input
                    placeholder="e.g. Guatemala"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                  />
                </label>

                <label className="space-y-1.5 text-xs font-semibold text-[#263A36]">
                  <span>Event date (optional)</span>
                  <Input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <label className="block space-y-1.5 text-xs font-semibold text-[#263A36]">
              <span>Operational description (optional)</span>
              <Textarea
                rows={3}
                placeholder="Notes about imagery source, cloud cover, or priority infrastructure..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>

            <div className="space-y-3 rounded-xl border border-[#DFE7E3] bg-[#F3F8FD] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#174A73]">
                    Building Localization Threshold ({threshold.toFixed(2)})
                  </div>
                  <p className="text-[11px] text-[#718078]">
                    Calibrated Notebook 07 threshold is 0.35; supported range 0.05 – 0.95.
                  </p>
                </div>
                <div className="flex gap-2">
                  {[0.35, 0.5].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setThreshold(preset)}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
                        Math.abs(threshold - preset) < 0.001
                          ? 'border-[#2563A6] bg-[#2563A6] text-[#FFFFFF]'
                          : 'border-[#DFE7E3] bg-[#FFFFFF] text-[#718078] hover:text-[#174A73]'
                      )}
                    >
                      {preset.toFixed(2)} {preset === 0.35 ? '· Calibrated' : '· Standard'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                aria-label="Localization threshold"
                className="ts-slider"
                style={{ '--slider-progress': `${thresholdPct}%` } as React.CSSProperties}
              />
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
              >
                Continue to Imagery Upload <ArrowRight size={15} />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 2: Light Blue Upload Sections with Soft Green Loaded Highlights */}
      {step === 2 && (
        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Step 2 · Upload Satellite Imagery</CardTitle>
              <CardDescription>
                Drag and drop matched pre- and post-disaster imagery (PNG, JPG, JPEG, WebP, or
                TIFF/GeoTIFF up to {maxUploadMb} MB).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <UploadDropCard
                title="Pre-Disaster Satellite Image"
                subtitle="Baseline intact imagery before event"
                image={pre}
                maxUploadMb={maxUploadMb}
                onSelect={(f) => void handleFileSelected(f, 'pre')}
                onClear={() => clearImage('pre')}
              />
              <UploadDropCard
                title="Post-Disaster Satellite Image"
                subtitle="After-event imagery to evaluate impact"
                image={post}
                maxUploadMb={maxUploadMb}
                onSelect={(f) => void handleFileSelected(f, 'post')}
                onClear={() => clearImage('post')}
              />
            </div>

            {pre?.width &&
              post?.width &&
              (pre.width !== post.width || pre.height !== post.height) && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#E8B84B]/50 bg-[#FDF6E2] p-3 text-xs text-[#8B6510]">
                  <AlertTriangle size={16} />
                  <span>
                    Pre ({pre.width}×{pre.height}) and post ({post.width}×{post.height}) dimensions
                    differ; FastAPI will bilinearly align post-disaster imagery before inference.
                  </span>
                </div>
              )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Back to Details
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={!pre || !post}
                  onClick={() => {
                    if (validateStep2()) setStep(4);
                  }}
                >
                  Skip Comparison
                </Button>
                <Button
                  variant="primary"
                  disabled={!pre || !post}
                  onClick={() => {
                    if (validateStep2()) setStep(3);
                  }}
                >
                  Inspect Comparison <ArrowRight size={15} />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 3 */}
      {step === 3 && pre && post && (
        <div className="space-y-4">
          <SatelliteComparisonViewer
            title="Step 3 · Pre/Post Visual Alignment Verification"
            leftLabel={`Pre-Disaster (${pre.name})`}
            leftSrc={pre.url}
            rightLabel={`Post-Disaster (${post.name})`}
            rightSrc={post.url}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft size={15} /> Change Imagery
            </Button>
            <Button variant="primary" onClick={() => setStep(4)}>
              Proceed to AI Assessment <ArrowRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4 */}
      {step === 4 && pre && post && (
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Step 4 · Execute Dual-Head Siamese U-Net Assessment</CardTitle>
              <CardDescription>
                Runs real ensemble inference on FastAPI (ResNet-34 45% + EfficientNet-B2 55%,
                3-view TTA, threshold {threshold.toFixed(2)}, min polygon 15 px²).
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#DFE7E3] bg-[#F3F8FD] p-3.5 text-xs">
                <div className="text-[#718078]">Event Name</div>
                <div className="mt-1 font-bold text-[#174A73]">{eventName}</div>
                <div className="mt-0.5 capitalize text-[#2563A6]">{disasterType}</div>
              </div>
              <div className="rounded-xl border border-[#DFE7E3] bg-[#F2F8F3] p-3.5 text-xs">
                <div className="text-[#718078]">Pre / Post Inputs</div>
                <div className="mt-1 truncate font-mono text-[#276749]">{pre.name}</div>
                <div className="truncate font-mono text-[#276749]">{post.name}</div>
              </div>
              <div className="rounded-xl border border-[#DFE7E3] bg-[#F6F8F7] p-3.5 text-xs">
                <div className="text-[#718078]">Pipeline Config</div>
                <div className="mt-1 font-semibold text-[#263A36]">
                  Threshold {threshold.toFixed(2)} · Max 1024px
                </div>
                <div className="text-[#718078]">Target: POST /api/assessments/infer</div>
              </div>
            </div>

            {!engineReady && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E8B84B]/50 bg-[#FDF6E2] p-3.5 text-xs text-[#8B6510]">
                <span className="flex items-center gap-2">
                  <AlertTriangle size={16} />
                  Backend inference engine is currently unreachable or checkpoints are not loaded.
                </span>
                <Button size="sm" variant="secondary" onClick={() => void modelsQuery.refetch()}>
                  <RefreshCw size={13} /> Retry Check
                </Button>
              </div>
            )}

            {inferMutation.isPending && (
              <div className="space-y-3 rounded-xl border border-[#69AEE8]/60 bg-[#EAF4FC] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span role="status" aria-live="polite" className="font-semibold text-[#174A73]">
                    {stageLabel || 'Processing inference…'}
                  </span>
                  <span className="font-mono font-semibold text-[#2563A6]">
                    {uploadPct < 100 ? `${uploadPct}% uploaded` : 'Inference running'}
                  </span>
                </div>
                <ProgressBar
                  value={uploadPct < 100 ? uploadPct : undefined}
                  indeterminate={uploadPct >= 100}
                />
              </div>
            )}

            {inferMutation.isError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4 text-xs text-[#9E2A27]"
              >
                <AlertTriangle size={17} className="mt-0.5 shrink-0 text-[#D9534F]" />
                <div>
                  <div className="font-bold">Inference Request Failed</div>
                  <p className="mt-0.5">
                    {inferMutation.error instanceof Error
                      ? inferMutation.error.message
                      : 'Backend returned an unexpected error.'}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={inferMutation.isPending}
                onClick={() => setStep(3)}
              >
                <ArrowLeft size={15} /> Back to Comparison
              </Button>

              <Button
                variant="primary"
                size="lg"
                disabled={inferMutation.isPending}
                onClick={() => void handleRunAssessment()}
              >
                <Sparkles size={16} />
                {inferMutation.isPending ? 'Running AI Assessment…' : 'Run AI Assessment'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* STEP 5: Green Success Indicators + Balanced Blue Actions */}
      {step === 5 && result && (
        <div className="space-y-5">
          <Card accent="green" className="bg-gradient-to-r from-[#E8F4EC] via-[#FFFFFF] to-[#EAF4FC]">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#276749]">
                  <ShieldCheck size={14} className="text-[#35A879]" /> Completed Backend Assessment ·{' '}
                  {result.assessment.id}
                </div>
                <h2 className="mt-1 text-xl font-extrabold text-[#174A73]">
                  {result.assessment.event_name}
                </h2>
                <p className="text-xs text-[#718078]">
                  {result.assessment.image_width}×{result.assessment.image_height} px ·{' '}
                  {result.assessment.georeferenced ? result.assessment.crs : 'Pixel space'} ·{' '}
                  {(result.assessment.inference_time_ms / 1000).toFixed(2)}s runtime
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={severityVariant(result.assessment.severity)}>
                  {result.assessment.severity}
                </Badge>
                <Button variant="secondary" size="sm" onClick={handleDownloadGeoJson}>
                  <Download size={14} /> GeoJSON
                </Button>
                <Button variant="softBlue" size="sm" onClick={() => navigate('/map')}>
                  <MapIcon size={14} /> Interactive Map
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    navigate(`/results/${encodeURIComponent(result.assessment.id)}`)
                  }
                >
                  Full Results View <ArrowRight size={14} />
                </Button>
              </div>
            </CardContent>
          </Card>

          {exportError && (
            <div className="rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]">
              {exportError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card accent="blue" className="p-4">
              <div className="text-xs text-[#718078]">Total Buildings</div>
              <div className="mt-1 text-2xl font-extrabold text-[#174A73]">
                {result.assessment.total_buildings}
              </div>
            </Card>
            <Card accent="green" className="p-4">
              <div className="text-xs text-[#718078]">Damaged Share</div>
              <div className="mt-1 text-2xl font-extrabold text-[#276749]">
                {result.assessment.damaged_percentage.toFixed(1)}%
              </div>
            </Card>
            <Card accent="blue" className="p-4">
              <div className="text-xs text-[#718078]">Mean Confidence</div>
              <div className="mt-1 text-2xl font-extrabold text-[#2563A6]">
                {(result.assessment.mean_loc_confidence * 100).toFixed(1)}%
              </div>
            </Card>
            <Card accent="green" className="p-4">
              <div className="text-xs text-[#718078]">GeoJSON Features</div>
              <div className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#276749]">
                <Radar size={18} className="text-[#35A879]" />
                {result.geojson.features.length}
              </div>
            </Card>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {DAMAGE_TIERS.map((tier) => {
              const meta = DAMAGE_META[tier];
              const count =
                tier === 'no-damage'
                  ? result.assessment.no_damage_count
                  : tier === 'minor-damage'
                    ? result.assessment.minor_damage_count
                    : tier === 'major-damage'
                      ? result.assessment.major_damage_count
                      : result.assessment.destroyed_count;
              const pct =
                result.assessment.total_buildings > 0
                  ? (count / result.assessment.total_buildings) * 100
                  : 0;
              return (
                <Card key={tier} className="p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#263A36]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    {meta.label}
                  </div>
                  <div className="mt-1.5 text-xl font-extrabold text-[#174A73]">{count}</div>
                  <div className="text-[11px] text-[#718078]">{pct.toFixed(1)}% of detected footprints</div>
                </Card>
              );
            })}
          </div>

          <SatelliteComparisonViewer
            title="Predicted AI Overlay vs. Baseline Imagery"
            leftLabel="Pre-Disaster RGB"
            leftSrc={resolveApiUrl(result.assessment.images.pre)}
            rightLabel="AI Damage Overlay"
            rightSrc={resolveApiUrl(result.assessment.images.overlay)}
            extraRightLayers={[
              {
                id: 'post',
                label: 'Post-Disaster RGB',
                src: resolveApiUrl(result.assessment.images.post),
              },
              {
                id: 'conf',
                label: 'Confidence Heatmap',
                src: resolveApiUrl(result.assessment.images.confidence),
              },
            ]}
          />
        </div>
      )}
    </motion.div>
  );
}

function UploadDropCard({
  title,
  subtitle,
  image,
  maxUploadMb,
  onSelect,
  onClear,
}: {
  title: string;
  subtitle: string;
  image: UploadedImageState | null;
  maxUploadMb: number;
  onSelect: (file: File | undefined) => void;
  onClear: () => void;
}) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onSelect(dropped);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setDragging(false);
      }}
      onDrop={handleDrop}
      className={cn(
        'rounded-2xl border-2 border-dashed p-4 transition-all duration-200',
        dragging
          ? 'scale-[1.01] border-[#35A879] bg-[#E8F4EC] shadow-[0_8px_24px_rgba(53,168,121,0.16)]'
          : image
            ? 'border-[#35A879] bg-[#F2F8F3] shadow-xs'
            : 'border-[#69AEE8] bg-[#F3F8FD] hover:-translate-y-0.5 hover:border-[#2563A6] hover:bg-[#EAF4FC] hover:shadow-sm'
      )}
    >
      <input
        id={inputId}
        type="file"
        className="sr-only"
        accept="image/png,image/jpeg,image/webp,image/tiff,.tif,.tiff"
        onChange={(e) => {
          onSelect(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {image ? (
        <div className="space-y-3">
          {image.url ? (
            <img
              src={image.url}
              alt={`${title} preview`}
              className="h-52 w-full rounded-xl border border-[#DFE7E3] bg-[#FFFFFF] object-contain"
            />
          ) : (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-[#8BBFA5] bg-[#E8F4EC] p-4 text-center">
              <FileImage size={32} className="text-[#276749]" />
              <div className="mt-2 text-sm font-bold text-[#276749]">GeoTIFF / TIFF Ready</div>
              <p className="mt-1 text-xs text-[#718078]">
                Backend Rasterio decoder will extract RGB bands &amp; CRS georeferencing on upload.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-xs font-bold text-[#276749]">
                <CheckCircle2 size={14} className="shrink-0 text-[#35A879]" />
                <span className="truncate">{image.name}</span>
              </div>
              <div className="text-[11px] text-[#718078]">
                {formatBytes(image.sizeBytes)}
                {image.width && image.height ? ` · ${image.width}×${image.height} px` : ''}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label
                htmlFor={inputId}
                className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#69AEE8] bg-[#EAF4FC] px-2.5 text-xs font-semibold text-[#174A73] hover:bg-[#dceefa]"
              >
                Replace
              </label>
              <Button size="sm" variant="destructive" onClick={onClear}>
                <Trash2 size={13} /> Clear
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex h-60 cursor-pointer flex-col items-center justify-center text-center"
        >
          <div
            className={cn(
              'flex h-12 w-12 items-center justify-center rounded-2xl border border-[#69AEE8]/60 bg-[#EAF4FC] text-[#2563A6] transition-transform duration-200',
              dragging && 'scale-110 bg-[#E8F4EC] text-[#276749]'
            )}
          >
            <CloudUpload size={22} />
          </div>
          <div className="mt-3 text-sm font-bold text-[#174A73]">{title}</div>
          <p className="mt-0.5 text-xs text-[#718078]">{subtitle}</p>
          <div className="mt-3 rounded-full border border-[#69AEE8]/50 bg-[#FFFFFF] px-3 py-1 text-xs text-[#263A36] shadow-xs">
            Drag &amp; drop or <span className="font-bold text-[#2563A6]">browse files</span>
          </div>
          <div className="mt-2 text-[11px] text-[#718078]">
            PNG, JPG, JPEG, WebP, TIFF/GeoTIFF · Max {maxUploadMb} MB
          </div>
        </label>
      )}
    </div>
  );
}
