import { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { DAMAGE_META, DAMAGE_TIERS } from '../constants/damage';
import { useAssessmentsQuery, useBenchmarkQuery } from '../hooks/useTerraShieldQueries';
import { BarList, DonutChart } from '../components/charts/SvgCharts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/primitives';

export function AnalyticsPage() {
  const assessmentsQuery = useAssessmentsQuery(100);
  const benchmarkQuery = useBenchmarkQuery();

  const assessments = assessmentsQuery.data?.assessments ?? [];
  const benchmark = benchmarkQuery.data;

  const liveStats = useMemo(() => {
    let totalBuildings = 0;
    let damaged = 0;
    let georef = 0;
    const tierTotals: Record<string, number> = {
      'no-damage': 0,
      'minor-damage': 0,
      'major-damage': 0,
      destroyed: 0,
    };
    const byDisaster = new Map<
      string,
      { category: string; runs: number; noDmg: number; minor: number; major: number; destroyed: number }
    >();

    for (const a of assessments) {
      totalBuildings += a.total_buildings;
      damaged += a.damaged_buildings;
      if (a.georeferenced) georef += 1;
      tierTotals['no-damage'] += a.no_damage_count;
      tierTotals['minor-damage'] += a.minor_damage_count;
      tierTotals['major-damage'] += a.major_damage_count;
      tierTotals.destroyed += a.destroyed_count;

      const cur = byDisaster.get(a.disaster_type) ?? {
        category: a.disaster_type,
        runs: 0,
        noDmg: 0,
        minor: 0,
        major: 0,
        destroyed: 0,
      };
      cur.runs += 1;
      cur.noDmg += a.no_damage_count;
      cur.minor += a.minor_damage_count;
      cur.major += a.major_damage_count;
      cur.destroyed += a.destroyed_count;
      byDisaster.set(a.disaster_type, cur);
    }

    return {
      totalBuildings,
      damaged,
      georef,
      pixel: assessments.length - georef,
      damageRate: totalBuildings > 0 ? (damaged / totalBuildings) * 100 : 0,
      tierChart: DAMAGE_TIERS.map((t) => ({
        name: DAMAGE_META[t].label,
        color: DAMAGE_META[t].color,
        count: tierTotals[t],
      })),
      disasterComparison: Array.from(byDisaster.values()),
      severityTrend: [...assessments]
        .slice(0, 15)
        .reverse()
        .map((a) => ({
          event: a.event_name.length > 14 ? `${a.event_name.slice(0, 13)}…` : a.event_name,
          damagedPct: Number(a.damaged_percentage.toFixed(1)),
          confidence: Number((a.mean_loc_confidence * 100).toFixed(1)),
        })),
    };
  }, [assessments]);

  const benchmarkClassBars = useMemo(
    () =>
      benchmark?.per_class_metrics
        .filter((r) => r.Class !== 'background')
        .map((r) => ({
          name: r.Class,
          precision: Number((r.Precision * 100).toFixed(2)),
          recall: Number((r['Recall / Sensitivity'] * 100).toFixed(2)),
          f1: Number((r['F1-Score'] * 100).toFixed(2)),
        })) ?? [],
    [benchmark]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div>
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2563A6]">
          Operational &amp; Model Intelligence
        </div>
        <h1 className="text-2xl font-extrabold text-[#174A73]">Analytics</h1>
        <p className="text-sm text-[#718078]">
          Aggregated disaster damage statistics from persisted assessments alongside historical xView2
          test benchmarks.
        </p>
      </div>

      {/* Balanced Blue / Green / Amber Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card accent="blue" className="p-4">
          <div className="text-xs text-[#718078]">Persisted Assessments</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#174A73]">{assessments.length}</div>
          <div className="mt-1 text-[11px] text-[#718078]">
            {liveStats.georef} GeoTIFF · {liveStats.pixel} Pixel-space
          </div>
        </Card>
        <Card accent="blue" className="p-4">
          <div className="text-xs text-[#718078]">Detected Buildings</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#2563A6]">
            {liveStats.totalBuildings.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">Sum across completed scenes</div>
        </Card>
        <Card accent="amber" className="p-4">
          <div className="text-xs text-[#718078]">Impacted Buildings</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#F08A45]">
            {liveStats.damaged.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">
            {liveStats.damageRate.toFixed(1)}% overall impact rate
          </div>
        </Card>
        <Card accent="green" className="p-4">
          <div className="text-xs text-[#718078]">Historical xView2 Score</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#276749]">
            {benchmark ? `${(benchmark.headline.xview2_score * 100).toFixed(2)}%` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">
            {benchmark ? `${benchmark.test_tiles} untouched test tiles` : 'Loading benchmark…'}
          </div>
        </Card>
      </div>

      {/* Persisted Assessment Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Building Damage Distribution</CardTitle>
              <CardDescription>Aggregated across stored backend assessments</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={liveStats.tierChart} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#718078', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#718078', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE7E3',
                      borderRadius: 10,
                      color: '#263A36',
                    }}
                  />
                  <Bar dataKey="count" name="Buildings" radius={[6, 6, 0, 0]}>
                    {liveStats.tierChart.map((d) => (
                      <Cell key={d.name} fill={d.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Disaster Category Comparison</CardTitle>
              <CardDescription>Impact tier breakdown grouped by disaster type</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={liveStats.disasterComparison}
                  margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                >
                  <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: '#718078', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#718078', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE7E3',
                      borderRadius: 10,
                      color: '#263A36',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="noDmg" stackId="a" name="No Damage" fill={DAMAGE_META['no-damage'].color} />
                  <Bar dataKey="minor" stackId="a" name="Minor Damage" fill={DAMAGE_META['minor-damage'].color} />
                  <Bar dataKey="major" stackId="a" name="Major Damage" fill={DAMAGE_META['major-damage'].color} />
                  <Bar dataKey="destroyed" stackId="a" name="Destroyed" fill={DAMAGE_META.destroyed.color} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick SVG Proportional Breakdown (Complementing Recharts) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Damage Ratio Overview</CardTitle>
              <CardDescription>Compact SVG composition across all persisted runs</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex justify-center">
            <DonutChart
              slices={liveStats.tierChart.map((d) => ({
                label: d.name,
                value: d.count,
                color: d.color,
              }))}
              centerLabel="Buildings"
              centerValue={liveStats.totalBuildings.toLocaleString()}
              size={168}
            />
          </CardContent>
        </Card>

        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Buildings by Disaster Category</CardTitle>
              <CardDescription>Ranked cumulative building count per event type</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              data={liveStats.disasterComparison
                .map((row) => ({
                  label: row.category.charAt(0).toUpperCase() + row.category.slice(1),
                  value: row.noDmg + row.minor + row.major + row.destroyed,
                  color: '#2563A6',
                }))
                .sort((a, b) => b.value - a.value)}
              unit=" bldgs"
            />
          </CardContent>
        </Card>
      </div>

      {/* Severity Trend */}
      <Card accent="blue">
        <CardHeader>
          <div>
            <CardTitle>Assessment Severity &amp; Localization Confidence Trends</CardTitle>
            <CardDescription>Chronological progression across stored assessment runs</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={liveStats.severityTrend} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="event" tick={{ fill: '#718078', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#718078', fontSize: 11 }} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#DFE7E3',
                    borderRadius: 10,
                    color: '#263A36',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="damagedPct"
                  name="Damaged Buildings %"
                  stroke="#F08A45"
                  strokeWidth={2.4}
                />
                <Line
                  type="monotone"
                  dataKey="confidence"
                  name="Mean Confidence %"
                  stroke="#2563A6"
                  strokeWidth={2.4}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Historical Benchmarks */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#69AEE8]/55 bg-[#EAF4FC] p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <Info size={16} className="mt-0.5 shrink-0 text-[#2563A6]" />
            <div>
              <b className="text-[#174A73]">Historical xView2 Model Benchmarks (933 Untouched Test Tiles)</b>
              <p className="mt-0.5 text-[#718078]">
                Metrics below come directly from <code>GET /api/benchmark</code> evaluating the
                trained ensemble against ground-truth xView2 test masks, distinct from uploaded scene
                statistics above.
              </p>
            </div>
          </div>
          <Badge variant="ocean">Historical Holdout Split</Badge>
        </div>

        {benchmarkQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4 text-xs text-[#9E2A27]"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle size={16} />
              Failed to load benchmark metrics:{' '}
              {benchmarkQuery.error instanceof Error
                ? benchmarkQuery.error.message
                : 'Backend error.'}
            </span>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void benchmarkQuery.refetch()}
              disabled={benchmarkQuery.isFetching}
            >
              <RefreshCw size={13} className={benchmarkQuery.isFetching ? 'animate-spin' : ''} />
              Retry
            </Button>
          </div>
        ) : benchmark ? (
          <Card accent="green">
            <CardHeader>
              <div>
                <CardTitle>Historical Per-Class Ensemble Performance (%)</CardTitle>
                <CardDescription>
                  Precision, Recall, and F1-Score across 4 foreground damage classes (933 test tiles)
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={benchmarkClassBars} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#718078', fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: '#718078', fontSize: 11 }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DFE7E3',
                        borderRadius: 10,
                        color: '#263A36',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="precision" name="Precision %" fill="#2563A6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="recall" name="Recall %" fill="#E8B84B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="f1" name="F1-Score %" fill="#35A879" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </motion.div>
  );
}
