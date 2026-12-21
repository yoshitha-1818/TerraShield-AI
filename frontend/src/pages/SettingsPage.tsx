import { useState } from 'react';
import { motion } from 'motion/react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Cpu, FileCode2, RefreshCw, RotateCcw } from 'lucide-react';
import {
  QUERY_KEYS,
  useHealthQuery,
  useModelsStatusQuery,
  useOpenApiSummaryQuery,
} from '../hooks/useTerraShieldQueries';
import {
  DEFAULT_API_BASE,
  getApiBaseUrl,
  isUsingSameOriginProxy,
  setApiBaseUrl,
} from '../services/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EndpointTable,
  Input,
} from '../components/ui/primitives';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [apiInput, setApiInput] = useState(getApiBaseUrl());

  const healthQuery = useHealthQuery();
  const modelsQuery = useModelsStatusQuery();
  const openApiQuery = useOpenApiSummaryQuery();

  const applyUrl = async (nextUrl: string) => {
    const saved = setApiBaseUrl(nextUrl);
    setApiInput(saved);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.health }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.modelsStatus }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.benchmark }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.assessments }),
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openApiSummary }),
    ]);
  };

  const health = healthQuery.data;
  const models = modelsQuery.data;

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
            Backend &amp; Runtime Configuration
          </div>
          <h1 className="text-2xl font-extrabold text-[#174A73]">Settings &amp; System Status</h1>
          <p className="text-sm text-[#718078]">
            Manage the FastAPI inference endpoint URL and inspect live PyTorch checkpoint readiness.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            void healthQuery.refetch();
            void modelsQuery.refetch();
          }}
          disabled={healthQuery.isFetching || modelsQuery.isFetching}
        >
          <RefreshCw
            size={14}
            className={healthQuery.isFetching || modelsQuery.isFetching ? 'animate-spin' : ''}
          />
          Refresh Diagnostics
        </Button>
      </div>

      <Card accent="blue">
        <CardHeader>
          <div>
            <CardTitle>FastAPI Inference Service URL</CardTitle>
            <CardDescription>
              Configured default via <code>VITE_API_BASE_URL</code>: <code>{DEFAULT_API_BASE}</code>
              {isUsingSameOriginProxy() ? ' · Currently routing via Vite same-origin proxy' : ''}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[260px] flex-1 space-y-1.5 text-xs font-semibold text-[#263A36]">
              <span>Backend Base URL</span>
              <Input
                type="url"
                value={apiInput}
                onChange={(e) => setApiInput(e.target.value)}
                placeholder={DEFAULT_API_BASE}
              />
            </label>
            <Button
              variant="primary"
              onClick={() => void applyUrl(apiInput)}
              disabled={healthQuery.isFetching}
            >
              {healthQuery.isFetching ? 'Testing…' : 'Save & Test Connection'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void applyUrl(DEFAULT_API_BASE)}
              disabled={healthQuery.isFetching}
            >
              <RotateCcw size={14} /> Reset Default
            </Button>
          </div>

          {healthQuery.isError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3.5 text-xs text-[#9E2A27]"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#D9534F]" />
              <span>
                Connection failed:{' '}
                {healthQuery.error instanceof Error
                  ? healthQuery.error.message
                  : 'Unable to reach backend.'}
              </span>
            </div>
          ) : health ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#8BBFA5] bg-[#E8F4EC] p-3.5 text-xs text-[#263A36]">
              <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#276749]" />
              <div>
                <b className="text-[#276749]">Connected to TerraShield FastAPI</b>
                <p className="mt-0.5 text-[#718078]">{health.message}</p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {models && (
        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Live Model &amp; Hardware Readiness</CardTitle>
              <CardDescription>
                Real-time telemetry from <code>GET /api/models/status</code>
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#69AEE8]/40 bg-[#F3F8FD] p-3.5">
                <div className="flex items-center justify-between text-xs text-[#718078]">
                  <span>Execution Device</span>
                  <Cpu size={14} className="text-[#2563A6]" />
                </div>
                <div className="mt-1.5 text-xl font-extrabold text-[#174A73]">
                  {models.device.toUpperCase()}
                </div>
                <div className="mt-0.5 text-[11px] text-[#718078]">
                  {models.gpu_name || 'CPU fallback active'}
                </div>
              </div>

              <div className="rounded-xl border border-[#8BBFA5]/50 bg-[#F2F8F3] p-3.5">
                <div className="text-xs text-[#718078]">Ensemble Strategy</div>
                <div className="mt-1.5 text-xl font-extrabold text-[#276749]">
                  {models.tta_views}-View TTA
                </div>
                <div className="mt-0.5 text-[11px] text-[#718078]">{models.ensemble_mode}</div>
              </div>

              <div className="rounded-xl border border-[#69AEE8]/40 bg-[#F3F8FD] p-3.5">
                <div className="text-xs text-[#718078]">VRAM Protection Cap</div>
                <div className="mt-1.5 text-xl font-extrabold text-[#2563A6]">
                  {models.max_inference_dim} px
                </div>
                <div className="mt-0.5 text-[11px] text-[#718078]">
                  AMP Mixed Precision: {models.mixed_precision ? 'Enabled' : 'Disabled'}
                </div>
              </div>

              <div className="rounded-xl border border-[#8BBFA5]/50 bg-[#F2F8F3] p-3.5">
                <div className="text-xs text-[#718078]">Upload Guardrail</div>
                <div className="mt-1.5 text-xl font-extrabold text-[#276749]">
                  {models.max_upload_mb} MB
                </div>
                <div className="mt-0.5 text-[11px] text-[#718078]">
                  Default threshold: {models.default_loc_threshold}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {Object.values(models.models).map((m, idx) => (
                <div
                  key={m.name}
                  className={`space-y-2 rounded-xl border border-[#DFE7E3] p-4 ${
                    idx % 2 === 0 ? 'bg-[#F3F8FD]' : 'bg-[#F2F8F3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-sm text-[#174A73]">{m.label}</b>
                    <Badge variant={m.loaded ? (idx % 2 === 0 ? 'ocean' : 'emerald') : 'destructive'}>
                      {m.loaded ? 'LOADED' : 'UNAVAILABLE'}
                    </Badge>
                  </div>
                  <div className="text-xs text-[#718078]">
                    Checkpoint: <code>{m.checkpoint_filename}</code> · Ensemble Weight:{' '}
                    {(m.weight * 100).toFixed(0)}%
                  </div>
                  <div className="font-mono text-xs text-[#263A36]">
                    Epoch {m.epoch ?? '—'} · Holdout Score:{' '}
                    {m.best_score !== null ? m.best_score.toFixed(4) : '—'}
                  </div>
                  {m.error && (
                    <div className="rounded-lg border border-[#D9534F]/40 bg-[#FCECEC] p-2 text-xs text-[#9E2A27]">
                      {m.error}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Read-only FastAPI Endpoint Inspector */}
      <Card accent="blue">
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileCode2 size={16} className="text-[#2563A6]" />
              FastAPI Endpoint Inspector (Read-Only)
            </CardTitle>
            <CardDescription>
              Live HTTP contract inspected from <code>GET /openapi.json</code> · No credentials or
              environment secrets exposed
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {openApiQuery.data && (
              <Badge variant="ocean">
                {openApiQuery.data.title} v{openApiQuery.data.version}
              </Badge>
            )}
            <Button
              size="sm"
              variant="softBlue"
              onClick={() => void openApiQuery.refetch()}
              disabled={openApiQuery.isFetching}
            >
              <RefreshCw size={13} className={openApiQuery.isFetching ? 'animate-spin' : ''} />
              Refresh Schema
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {openApiQuery.isLoading ? (
            <div className="py-6 text-center text-xs text-[#718078]">
              Loading OpenAPI route definitions…
            </div>
          ) : openApiQuery.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle size={15} />
                Failed to load OpenAPI specification:{' '}
                {openApiQuery.error instanceof Error
                  ? openApiQuery.error.message
                  : 'Unable to fetch /openapi.json.'}
              </span>
              <Button size="sm" variant="primary" onClick={() => void openApiQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : openApiQuery.data ? (
            <EndpointTable spec={openApiQuery.data} />
          ) : null}
        </CardContent>
      </Card>
    </motion.div>
  );
}
