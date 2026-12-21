import { useState } from 'react';
import { motion } from 'motion/react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Cpu, Info, Layers, RefreshCw } from 'lucide-react';
import { useBenchmarkQuery, useModelsStatusQuery } from '../hooks/useTerraShieldQueries';
import { BarList } from '../components/charts/SvgCharts';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/primitives';

export function ModelInfoPage() {
  const modelsQuery = useModelsStatusQuery();
  const benchmarkQuery = useBenchmarkQuery();
  const [tab, setTab] = useState<'resnet34' | 'efficientnet_b2'>('resnet34');

  const models = modelsQuery.data;
  const benchmark = benchmarkQuery.data;
  const activeHistory = benchmark?.training_histories[tab];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div>
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#276749]">
          Architecture &amp; Evaluation Reference
        </div>
        <h1 className="text-2xl font-extrabold text-[#174A73]">
          Dual-Head Siamese U-Net Ensemble
        </h1>
        <p className="text-sm text-[#718078]">
          Production PyTorch inference architecture paired with historical holdout evaluation benchmarks.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#69AEE8]/60 bg-[#EAF4FC] p-4 text-xs">
        <Info size={17} className="mt-0.5 shrink-0 text-[#2563A6]" />
        <div>
          <b className="text-[#174A73]">
            Important Distinction: Historical xView2 Benchmark Metrics vs. Individual Scene Predictions
          </b>
          <p className="mt-0.5 text-[#718078]">
            The F1, mIoU, and xView2 metrics below are historical benchmark results evaluated across
            the untouched 933-tile xView2 test dataset with ground-truth masks. Individual uploaded
            satellite scenes do not carry ground-truth masks and therefore report predicted building
            counts, damage categories, severity, and mean localization confidence.
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Siamese Feature Fusion</CardTitle>
              <CardDescription>Multi-scale temporal difference encoder</CardDescription>
            </div>
            <Layers size={18} className="text-[#2563A6]" />
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-[#263A36]">
            <p>
              Shared encoder weights extract multi-scale pre-disaster and post-disaster feature maps
              which are fused via <code>[pre, post, |post - pre|]</code>.
            </p>
            <div className="space-y-1 rounded-xl border border-[#DFE7E3] bg-[#F3F8FD] p-3 text-[#718078]">
              <div>• Head 1: Binary Building Localization (sigmoid)</div>
              <div>• Head 2: 4-Class Damage Classifier (softmax)</div>
              <div>• Threshold: Default 0.35 · Min Polygon Area: 15 px²</div>
            </div>
          </CardContent>
        </Card>

        {(['resnet34', 'efficientnet_b2'] as const).map((key) => {
          const live = models?.models?.[key];
          const isResNet = key === 'resnet34';
          return (
            <Card key={key} accent={isResNet ? 'green' : 'blue'}>
              <CardHeader>
                <div>
                  <CardTitle>{isResNet ? 'Model 1 · ResNet-34' : 'Model 2 · EfficientNet-B2'}</CardTitle>
                  <CardDescription>
                    Ensemble weight: <b>{isResNet ? '45%' : '55%'}</b>
                  </CardDescription>
                </div>
                <Badge variant={live?.loaded ? (isResNet ? 'emerald' : 'ocean') : 'warning'}>
                  {live?.loaded ? 'Loaded' : modelsQuery.isLoading ? 'Checking' : 'Offline'}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div>
                  <span className="text-[#718078]">Checkpoint file:</span>{' '}
                  <code>
                    {isResNet ? 'dual_head_siamese_best.pth' : 'dual_head_efficientnet_b2_best.pth'}
                  </code>
                </div>
                <div>
                  <span className="text-[#718078]">Live epoch / holdout score:</span>{' '}
                  <span className="font-mono font-semibold text-[#263A36]">
                    {live?.epoch ?? '—'} · {live?.best_score ? live.best_score.toFixed(4) : '—'}
                  </span>
                </div>
                <div
                  className={`rounded-xl border border-[#DFE7E3] p-2.5 text-[11px] text-[#718078] ${
                    isResNet ? 'bg-[#F2F8F3]' : 'bg-[#F3F8FD]'
                  }`}
                >
                  3-View Test-Time Augmentation: Original image, Horizontal flip, Vertical flip.
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {benchmarkQuery.isError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4 text-xs text-[#9E2A27]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle size={16} />
            Failed to load benchmark report:{' '}
            {benchmarkQuery.error instanceof Error ? benchmarkQuery.error.message : 'Backend error.'}
          </span>
          <Button size="sm" variant="primary" onClick={() => void benchmarkQuery.refetch()}>
            <RefreshCw size={13} /> Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Localization F1', val: `${((benchmark?.headline.localization_f1 ?? 0.8487) * 100).toFixed(2)}%`, sub: 'Historical benchmark', accent: 'blue' as const },
              { label: 'Damage Macro F1', val: `${((benchmark?.headline.damage_macro_f1 ?? 0.6716) * 100).toFixed(2)}%`, sub: '4 foreground classes', accent: 'green' as const },
              { label: 'xView2 Score', val: `${((benchmark?.headline.xview2_score ?? 0.7247) * 100).toFixed(2)}%`, sub: '0.3 Loc + 0.7 Dmg', accent: 'blue' as const },
              { label: 'Destroyed F1', val: `${((benchmark?.headline.destroyed_f1 ?? 0.7209) * 100).toFixed(2)}%`, sub: 'Class 4 holdout F1', accent: 'red' as const },
              { label: 'Minor Damage F1', val: `${((benchmark?.headline.minor_damage_f1 ?? 0.4810) * 100).toFixed(2)}%`, sub: `${benchmark?.test_tiles ?? 933} test tiles`, accent: 'amber' as const },
            ].map((item) => (
              <Card key={item.label} accent={item.accent} className="p-4">
                <div className="flex items-center justify-between text-xs text-[#718078]">
                  <span>{item.label}</span>
                  <Cpu size={14} className={item.accent === 'green' ? 'text-[#276749]' : 'text-[#2563A6]'} />
                </div>
                <div className="mt-1.5 text-2xl font-extrabold text-[#174A73]">{item.val}</div>
                <div className="mt-1 text-[11px] text-[#718078]">{item.sub}</div>
              </Card>
            ))}
          </div>

          {activeHistory && (
            <Card accent="blue">
              <CardHeader>
                <div>
                  <CardTitle>Checkpoint Training &amp; Holdout Progression</CardTitle>
                  <CardDescription>
                    Best xView2 score {activeHistory.best_score.toFixed(4)} at Epoch{' '}
                    {activeHistory.best_epoch}
                  </CardDescription>
                </div>
                <div className="flex rounded-lg border border-[#DFE7E3] bg-[#F3F8FD] p-0.5" role="tablist">
                  {(['resnet34', 'efficientnet_b2'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={tab === k}
                      onClick={() => setTab(k)}
                      className={`rounded-md px-3 py-1 text-xs font-semibold ${
                        tab === k
                          ? 'bg-[#2563A6] text-[#FFFFFF]'
                          : 'text-[#718078] hover:text-[#174A73]'
                      }`}
                    >
                      {k === 'resnet34' ? 'ResNet-34 (31 epochs)' : 'EfficientNet-B2 (26 epochs)'}
                    </button>
                  ))}
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={activeHistory.epochs} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid stroke="#DFE7E3" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="epoch" tick={{ fill: '#718078', fontSize: 11 }} />
                      <YAxis domain={[0, 1]} tick={{ fill: '#718078', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#DFE7E3',
                          borderRadius: 10,
                          color: '#263A36',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="loc_f1" name="Localization F1" stroke="#2563A6" strokeWidth={2.2} dot={false} />
                      <Line type="monotone" dataKey="fg_macro_f1" name="Damage Macro F1" stroke="#35A879" strokeWidth={2.2} dot={false} />
                      <Line type="monotone" dataKey="xview2_score" name="xView2 Score" stroke="#E8B84B" strokeWidth={2.2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          {benchmark && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card accent="green">
                <CardHeader>
                  <div>
                    <CardTitle>Historical Per-Class Ensemble F1</CardTitle>
                    <CardDescription>
                      Holdout F1-Score (%) across 4 damage classes · {benchmark.test_tiles} test tiles
                    </CardDescription>
                  </div>
                  <Badge variant="emerald">Historical Split</Badge>
                </CardHeader>
                <CardContent>
                  <BarList
                    data={benchmark.per_class_metrics
                      .filter((r) => r.Class !== 'background')
                      .map((r) => ({
                        label: r.Class,
                        value: Number((r['F1-Score'] * 100).toFixed(2)),
                        color:
                          r.Class.toLowerCase().includes('no')
                            ? '#35A879'
                            : r.Class.toLowerCase().includes('minor')
                              ? '#E8B84B'
                              : r.Class.toLowerCase().includes('major')
                                ? '#F08A45'
                                : '#D9534F',
                      }))}
                    unit="%"
                  />
                </CardContent>
              </Card>

              <Card accent="blue">
                <CardHeader>
                  <div>
                    <CardTitle>Backbone &amp; Ensemble xView2 Comparison</CardTitle>
                    <CardDescription>
                      Historical holdout xView2 score (%) reported by GET /api/benchmark
                    </CardDescription>
                  </div>
                  <Badge variant="ocean">Historical Split</Badge>
                </CardHeader>
                <CardContent>
                  <BarList
                    data={benchmark.model_comparison.map((row, idx) => ({
                      label: row.method,
                      value: Number((row.xview2_score * 100).toFixed(2)),
                      color: idx === benchmark.model_comparison.length - 1 ? '#35A879' : '#2563A6',
                    }))}
                    unit="%"
                  />
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
