import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Flame,
  Globe2,
  MapPin,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  useAssessmentsQuery,
  useBenchmarkQuery,
  useHealthQuery,
  useModelsStatusQuery,
} from '../hooks/useTerraShieldQueries';
import {
  DAMAGE_META,
  DAMAGE_TIERS,
  formatUtcDate,
  severityVariant,
} from '../constants/damage';
import { resolveApiUrl } from '../services/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  KpiCard,
} from '../components/ui/primitives';
import Globe3D, { type GlobeMarker } from '../components/Globe3D';
import { DonutChart } from '../components/charts/SvgCharts';

export function OverviewDashboardPage() {
  const navigate = useNavigate();

  const healthQuery = useHealthQuery();
  const modelsQuery = useModelsStatusQuery();
  const assessmentsQuery = useAssessmentsQuery(100);
  const benchmarkQuery = useBenchmarkQuery();

  const health = healthQuery.data;
  const models = modelsQuery.data;
  const assessments = assessmentsQuery.data?.assessments ?? [];
  const benchmark = benchmarkQuery.data;

  const isOnline = Boolean(health?.inference_ready);

  const summary = useMemo(() => {
    const totalAssessments = assessments.length;
    let totalBuildings = 0;
    let damagedBuildings = 0;
    let destroyedBuildings = 0;
    let noDamage = 0;
    let minorDamage = 0;
    let majorDamage = 0;
    let georefCount = 0;

    for (const a of assessments) {
      totalBuildings += a.total_buildings;
      damagedBuildings += a.damaged_buildings;
      destroyedBuildings += a.destroyed_count;
      noDamage += a.no_damage_count;
      minorDamage += a.minor_damage_count;
      majorDamage += a.major_damage_count;
      if (a.georeferenced) georefCount += 1;
    }

    const damagePct =
      totalBuildings > 0 ? (damagedBuildings / totalBuildings) * 100 : 0;

    return {
      totalAssessments,
      totalBuildings,
      damagedBuildings,
      destroyedBuildings,
      damagePct,
      noDamage,
      minorDamage,
      majorDamage,
      georefCount,
      pixelCount: totalAssessments - georefCount,
    };
  }, [assessments]);

  const distributionData = useMemo(
    () =>
      DAMAGE_TIERS.map((tier) => ({
        name: DAMAGE_META[tier].label,
        color: DAMAGE_META[tier].color,
        count:
          tier === 'no-damage'
            ? summary.noDamage
            : tier === 'minor-damage'
              ? summary.minorDamage
              : tier === 'major-damage'
                ? summary.majorDamage
                : summary.destroyedBuildings,
      })),
    [summary]
  );

  const trendData = useMemo(
    () =>
      [...assessments]
        .slice(0, 12)
        .reverse()
        .map((a) => ({
          label: a.event_name.length > 16 ? `${a.event_name.slice(0, 15)}…` : a.event_name,
          damagedPct: Number(a.damaged_percentage.toFixed(1)),
          buildings: a.total_buildings,
        })),
    [assessments]
  );

  const globeMarkers = useMemo<GlobeMarker[]>(() => {
    const pins: GlobeMarker[] = [];
    for (const a of assessments) {
      if (a.georeferenced && a.bounds_wgs84) {
        const [[south, west], [north, east]] = a.bounds_wgs84;
        pins.push({
          lat: (south + north) / 2,
          lon: (west + east) / 2,
          label: a.event_name,
        });
      }
    }
    return pins;
  }, [assessments]);

  const kpiSparks = useMemo(() => {
    const chronological = [...assessments].slice(0, 14).reverse();
    if (chronological.length < 2) {
      return {
        assessments: undefined,
        buildings: undefined,
        noDamage: undefined,
        damaged: undefined,
        destroyed: undefined,
      };
    }
    return {
      assessments: chronological.map((_, idx) => idx + 1),
      buildings: chronological.map((a) => a.total_buildings),
      noDamage: chronological.map((a) => a.no_damage_count),
      damaged: chronological.map((a) => a.damaged_buildings),
      destroyed: chronological.map((a) => a.destroyed_count),
    };
  }, [assessments]);

  const donutSlices = useMemo(
    () =>
      distributionData.map((d) => ({
        label: d.name,
        value: d.count,
        color: d.color,
      })),
    [distributionData]
  );

  const handleRetryAll = () => {
    void healthQuery.refetch();
    void modelsQuery.refetch();
    void assessmentsQuery.refetch();
    void benchmarkQuery.refetch();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Balanced Blue + Green Hero with Interactive Orbital Globe */}
      <div className="relative overflow-hidden rounded-2xl border border-[#DFE7E3] bg-gradient-to-br from-[#EAF4FC] via-[#FFFFFF] to-[#E8F4EC] p-6 shadow-[0_6px_24px_rgba(23,74,115,0.06)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-[#69AEE8]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 right-12 h-56 w-56 rounded-full bg-[#35A879]/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#69AEE8]/45 bg-[#FFFFFF]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563A6] backdrop-blur">
              <Globe2 size={14} className="text-[#35A879]" /> Satellite Disaster Intelligence Platform
            </div>
            <h1 className="text-2xl font-extrabold text-[#174A73] sm:text-3xl">
              TerraShield AI Operations Center
            </h1>
            <p className="max-w-2xl text-sm text-[#718078]">
              Compare pre- and post-disaster satellite imagery using Dual-Head Siamese U-Net ensemble
              models to detect buildings and classify structural damage.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button variant="secondary" onClick={() => navigate('/map')}>
                <MapPin size={16} /> Explore Map
              </Button>
              <Button variant="primary" onClick={() => navigate('/assessments/new')}>
                <PlusCircle size={16} /> New Assessment
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center self-center rounded-2xl border border-[#DFE7E3]/90 bg-[#FFFFFF]/75 px-4 py-3 shadow-sm backdrop-blur lg:shrink-0">
            <Globe3D markers={globeMarkers} size={188} />
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#718078]">
              <span className="h-2 w-2 rounded-full bg-[#35A879]" />
              <span>
                {globeMarkers.length > 0
                  ? `${globeMarkers.length} WGS84 georeferenced scene${globeMarkers.length === 1 ? '' : 's'} pinned`
                  : 'Pixel-space mode active (no WGS84 pins yet)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Alternating Blue & Green Engine / Model Cards */}
      {healthQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#D9534F]" />
            <div>
              <div className="text-sm font-bold text-[#9E2A27]">
                Backend Inference Engine Offline
              </div>
              <p className="text-xs text-[#9E2A27]/85">
                {healthQuery.error instanceof Error
                  ? healthQuery.error.message
                  : 'Unable to reach http://127.0.0.1:8000.'}
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleRetryAll}
            disabled={healthQuery.isFetching}
          >
            <RefreshCw size={14} className={healthQuery.isFetching ? 'animate-spin' : ''} />
            Retry Connection
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <Card accent="blue" className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#718078]">FastAPI Health</span>
              <Badge variant={isOnline ? 'ocean' : 'warning'}>
                {healthQuery.isLoading ? 'Checking' : isOnline ? 'Online' : 'Degraded'}
              </Badge>
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm font-bold text-[#174A73]">
              <CheckCircle2
                size={16}
                className={isOnline ? 'text-[#2563A6]' : 'text-[#E8B84B]'}
              />
              <span>{health?.device ? `${health.device.toUpperCase()} Runtime` : 'Connecting…'}</span>
            </div>
            <p className="mt-1 line-clamp-1 text-xs text-[#718078]">
              {health?.message ?? 'Verifying inference readiness…'}
            </p>
          </Card>

          {(['resnet34', 'efficientnet_b2'] as const).map((key, idx) => {
            const ckpt = health?.checkpoints?.[key];
            const modelMeta = models?.models?.[key];
            const title =
              key === 'resnet34' ? 'ResNet-34 Backbone (45%)' : 'EfficientNet-B2 Backbone (55%)';
            const isGreen = idx % 2 === 0;
            return (
              <Card key={key} accent={isGreen ? 'green' : 'blue'} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#718078]">{title}</span>
                  <Badge variant={ckpt?.loaded ? (isGreen ? 'emerald' : 'ocean') : 'destructive'}>
                    {ckpt?.loaded ? 'Loaded' : 'Offline'}
                  </Badge>
                </div>
                <div
                  className={`mt-2 font-mono text-xs font-semibold ${
                    isGreen ? 'text-[#276749]' : 'text-[#2563A6]'
                  }`}
                >
                  {ckpt?.filename ?? modelMeta?.checkpoint_filename ?? '—'}
                </div>
                <p className="mt-1 text-xs text-[#718078]">
                  {modelMeta?.epoch
                    ? `Epoch ${modelMeta.epoch} · Holdout xView2 ${modelMeta.best_score?.toFixed(4) ?? '—'}`
                    : 'Checkpoint status live from /api/models/status'}
                </p>
              </Card>
            );
          })}
        </div>
      )}

      {/* KPI Cards: Blue for Total/Detected, Green for No-Damage, Orange/Red for Damage & Destroyed */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          title="Total Assessments"
          value={assessmentsQuery.isLoading ? '—' : summary.totalAssessments}
          sub="Persisted in SQLite database"
          icon={<ShieldCheck size={16} />}
          tone="blue"
          spark={kpiSparks.assessments}
        />

        <KpiCard
          title="Buildings Detected"
          value={summary.totalBuildings.toLocaleString()}
          sub="Across completed scenes"
          icon={<Building2 size={16} />}
          tone="blue"
          spark={kpiSparks.buildings}
        />

        <KpiCard
          title="No-Damage Buildings"
          value={summary.noDamage.toLocaleString()}
          sub={`Benchmark xView2: ${benchmark ? `${(benchmark.headline.xview2_score * 100).toFixed(2)}%` : '—'}`}
          icon={<CheckCircle2 size={16} />}
          tone="green"
          spark={kpiSparks.noDamage}
        />

        <KpiCard
          title="Damaged Buildings"
          value={summary.damagedBuildings.toLocaleString()}
          sub={`${summary.damagePct.toFixed(1)}% overall damage ratio`}
          icon={<ShieldAlert size={16} />}
          tone="amber"
          spark={kpiSparks.damaged}
        />

        <KpiCard
          title="Destroyed Buildings"
          value={summary.destroyedBuildings.toLocaleString()}
          sub="Total structural collapse"
          icon={<Flame size={16} />}
          tone="red"
          spark={kpiSparks.destroyed}
        />
      </div>

      {/* Charts + Geographic Overview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Damage Distribution</CardTitle>
              <CardDescription>Building counts across completed assessments</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {summary.totalBuildings === 0 ? (
              <div className="flex h-60 flex-col items-center justify-center text-center text-xs text-[#718078]">
                <p>No completed assessment buildings yet.</p>
                <Button size="sm" className="mt-3" onClick={() => navigate('/assessments/new')}>
                  Run First Assessment
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex justify-center">
                  <DonutChart
                    slices={donutSlices}
                    centerLabel="Buildings"
                    centerValue={summary.totalBuildings.toLocaleString()}
                    size={148}
                  />
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={distributionData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#718078', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#718078', fontSize: 11 }} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#DFE7E3',
                          borderRadius: 10,
                          color: '#263A36',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" name="Buildings" radius={[6, 6, 0, 0]}>
                        {distributionData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Disaster Impact Trends</CardTitle>
              <CardDescription>Damaged percentage across recent scenes</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {trendData.length === 0 ? (
              <div className="flex h-60 items-center justify-center text-xs text-[#718078]">
                Run assessments to plot severity trends over time.
              </div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#718078', fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#718078', fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DFE7E3',
                        borderRadius: 10,
                        color: '#263A36',
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="damagedPct"
                      name="Damaged %"
                      stroke="#2563A6"
                      strokeWidth={2.5}
                      dot={{ fill: '#35A879', r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Geographic Overview</CardTitle>
              <CardDescription>Spatial coordinate coverage across stored runs</CardDescription>
            </div>
            <Globe2 size={18} className="text-[#2563A6]" />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#69AEE8]/45 bg-[#EAF4FC] p-3">
                <div className="text-[11px] font-semibold text-[#174A73]">Georeferenced (WGS84)</div>
                <div className="mt-1 text-xl font-extrabold text-[#2563A6]">
                  {summary.georefCount}
                </div>
              </div>
              <div className="rounded-xl border border-[#8BBFA5]/60 bg-[#E8F4EC] p-3">
                <div className="text-[11px] font-semibold text-[#276749]">Pixel-Space Scenes</div>
                <div className="mt-1 text-xl font-extrabold text-[#276749]">
                  {summary.pixelCount}
                </div>
              </div>
            </div>

            {assessments.length > 0 ? (
              <div className="space-y-1.5 rounded-xl border border-[#DFE7E3] bg-[#F6F8F7] p-3 text-xs">
                <div className="font-bold text-[#174A73]">Latest Geo-Scene</div>
                <div className="font-medium text-[#263A36]">{assessments[0].event_name}</div>
                <div className="font-mono text-[11px] text-[#718078]">
                  {assessments[0].georeferenced
                    ? `${assessments[0].crs} · WGS84 bounds ready`
                    : `${assessments[0].image_width}×${assessments[0].image_height} px (pixel mode)`}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#AEB8B5] bg-[#F6F8F7] p-3 text-xs text-[#718078]">
                Upload a GeoTIFF with CRS metadata to project building footprints onto OpenStreetMap.
              </div>
            )}

            <Button variant="secondary" className="w-full" onClick={() => navigate('/map')}>
              Open Interactive Map <ArrowRight size={14} />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Assessments */}
      <Card accent="green">
        <CardHeader>
          <div>
            <CardTitle>Recent Assessments</CardTitle>
            <CardDescription>Live records persisted in the FastAPI SQLite repository</CardDescription>
          </div>
          <Button variant="softBlue" size="sm" onClick={() => navigate('/history')}>
            View All History <ArrowRight size={14} />
          </Button>
        </CardHeader>
        <CardContent>
          {assessmentsQuery.isError ? (
            <div className="rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]">
              Failed to load assessments:{' '}
              {assessmentsQuery.error instanceof Error
                ? assessmentsQuery.error.message
                : 'Backend unreachable.'}
            </div>
          ) : assessments.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#718078]">
              No completed assessments stored yet. Start a new assessment to run real Dual-Head
              Siamese U-Net inference.
            </div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Recent assessments">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DFE7E3] text-[11px] uppercase tracking-wider text-[#718078]">
                    <th scope="col" className="py-3 pr-4 font-semibold">Event</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Category</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Date (UTC)</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Buildings</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Damaged %</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Severity</th>
                    <th scope="col" className="py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EEEC]">
                  {assessments.slice(0, 6).map((a) => (
                    <tr key={a.id} className="hover:bg-[#F3F8FD]">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveApiUrl(a.images.overlay)}
                            alt={`${a.event_name} overlay`}
                            className="h-10 w-10 rounded-lg border border-[#DFE7E3] object-cover"
                          />
                          <div>
                            <div className="font-semibold text-[#263A36]">{a.event_name}</div>
                            <div className="font-mono text-[11px] text-[#718078]">{a.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 capitalize text-[#263A36]">{a.disaster_type}</td>
                      <td className="py-3 pr-4 text-[#718078]">{formatUtcDate(a.created_at)}</td>
                      <td className="py-3 pr-4 font-mono font-semibold text-[#2563A6]">
                        {a.total_buildings}
                      </td>
                      <td className="py-3 pr-4 font-bold text-[#276749]">
                        {a.damaged_percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => navigate(`/results/${encodeURIComponent(a.id)}`)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
