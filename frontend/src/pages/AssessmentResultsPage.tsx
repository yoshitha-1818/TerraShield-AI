import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Building2,
  Download,
  FileText,
  Layers,
  PlusCircle,
  Radar,
  ShieldAlert,
} from 'lucide-react';
import { SatelliteComparisonViewer } from '../components/comparison/SatelliteComparisonViewer';
import { BarList, DonutChart } from '../components/charts/SvgCharts';
import { InteractiveDamageMap } from '../components/map/InteractiveDamageMap';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
} from '../components/ui/primitives';
import {
  DAMAGE_META,
  DAMAGE_TIERS,
  formatUtcDate,
  loadLocalDossiers,
  severityVariant,
} from '../constants/damage';
import {
  useAssessmentDetailQuery,
  useAssessmentsQuery,
} from '../hooks/useTerraShieldQueries';
import { downloadBinaryArtifact, resolveApiUrl } from '../services/api';
import type { DamageLabel } from '../types/api';

export function AssessmentResultsPage() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();

  const assessmentsQuery = useAssessmentsQuery(100);
  const assessments = assessmentsQuery.data?.assessments ?? [];

  const targetId = assessmentId || assessments[0]?.id;
  const detailQuery = useAssessmentDetailQuery(targetId);

  const assessment = detailQuery.data?.assessment ?? assessments.find((a) => a.id === targetId);
  const geojson = detailQuery.data?.geojson ?? null;

  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null);
  const [damageFilter, setDamageFilter] = useState<'all' | DamageLabel>('all');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    setSelectedBuildingId(geojson?.features[0]?.properties.building_id ?? null);
  }, [assessment?.id, geojson]);

  const dossiers = useMemo(() => loadLocalDossiers(), []);
  const dossier = assessment ? dossiers[assessment.id] : undefined;

  const features = geojson?.features ?? [];
  const filteredFeatures = useMemo(() => {
    if (damageFilter === 'all') return features;
    return features.filter((f) => f.properties.damage_label === damageFilter);
  }, [features, damageFilter]);

  const selectedFeature = useMemo(
    () => features.find((f) => f.properties.building_id === selectedBuildingId) ?? null,
    [features, selectedBuildingId]
  );

  if (assessmentsQuery.isLoading && !assessment) {
    return (
      <Card className="p-8 text-center text-sm text-[#718078]">
        Loading assessment results from backend…
      </Card>
    );
  }

  if (assessmentsQuery.isError) {
    return (
      <div className="rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4 text-sm text-[#9E2A27]">
        Failed to load assessments:{' '}
        {assessmentsQuery.error instanceof Error
          ? assessmentsQuery.error.message
          : 'Backend unreachable.'}
      </div>
    );
  }

  if (!assessment) {
    return (
      <Card accent="blue" className="p-10 text-center">
        <Radar size={32} className="mx-auto text-[#2563A6]" />
        <h2 className="mt-3 text-lg font-bold text-[#174A73]">No Completed Assessments Available</h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#718078]">
          Run an AI disaster assessment first to inspect damage statistics, interactive polygons,
          GeoJSON exports, and PDF reports.
        </p>
        <Button variant="primary" className="mt-4" onClick={() => navigate('/assessments/new')}>
          <PlusCircle size={15} /> Create Assessment
        </Button>
      </Card>
    );
  }

  const handleDownloadGeoJson = async () => {
    setDownloadError(null);
    try {
      await downloadBinaryArtifact(
        `${assessment.geojson_url}?download=true`,
        `${assessment.id}.geojson`
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'GeoJSON download failed.');
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadError(null);
    setDownloadingPdf(true);
    try {
      await downloadBinaryArtifact(
        assessment.report_url,
        `TerraShield_Report_${assessment.id}.pdf`
      );
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <Card className="border-[#DFE7E3] bg-gradient-to-r from-[#EAF4FC] via-[#FFFFFF] to-[#E8F4EC]">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={severityVariant(assessment.severity)}>{assessment.severity}</Badge>
              <span className="font-mono text-xs font-semibold text-[#2563A6]">{assessment.id}</span>
              <span className="text-xs capitalize text-[#718078]">· {assessment.disaster_type}</span>
            </div>
            <h1 className="text-xl font-extrabold text-[#174A73] sm:text-2xl">
              {assessment.event_name}
            </h1>
            <p className="text-xs text-[#718078]">
              {formatUtcDate(assessment.created_at)} · Threshold {assessment.loc_threshold.toFixed(2)} ·{' '}
              {assessment.image_width}×{assessment.image_height} px ·{' '}
              {(assessment.inference_time_ms / 1000).toFixed(2)}s inference
              {dossier?.country ? ` · ${dossier.country}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {assessments.length > 1 && (
              <Select
                aria-label="Select assessment"
                value={assessment.id}
                onChange={(e) => navigate(`/results/${encodeURIComponent(e.target.value)}`)}
                className="w-60"
              >
                {assessments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.event_name} ({item.id})
                  </option>
                ))}
              </Select>
            )}
            <Button variant="secondary" onClick={handleDownloadGeoJson}>
              <Download size={15} /> GeoJSON
            </Button>
            <Button variant="primary" onClick={handleDownloadPdf} disabled={downloadingPdf}>
              <FileText size={15} /> {downloadingPdf ? 'Generating PDF…' : 'PDF Report'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {(downloadError || detailQuery.isError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]"
        >
          <AlertTriangle size={15} />
          <span>
            {downloadError ||
              (detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Failed to load assessment detail.')}
          </span>
        </div>
      )}

      {/* Alternating Blue & Green Headline Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card accent="blue" className="p-4">
          <div className="flex items-center justify-between text-xs text-[#718078]">
            <span>Total Buildings</span>
            <Building2 size={15} className="text-[#2563A6]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#174A73]">
            {assessment.total_buildings.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">Polygons ≥ 15 px²</div>
        </Card>

        <Card accent="amber" className="p-4">
          <div className="flex items-center justify-between text-xs text-[#718078]">
            <span>Damaged Ratio</span>
            <ShieldAlert size={15} className="text-[#F08A45]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#F08A45]">
            {assessment.damaged_percentage.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">
            {assessment.damaged_buildings} impacted of {assessment.total_buildings}
          </div>
        </Card>

        <Card accent="green" className="p-4">
          <div className="flex items-center justify-between text-xs text-[#718078]">
            <span>Mean Loc Confidence</span>
            <Radar size={15} className="text-[#35A879]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#276749]">
            {(assessment.mean_loc_confidence * 100).toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">Ensemble localization probability</div>
        </Card>

        <Card accent="blue" className="p-4">
          <div className="flex items-center justify-between text-xs text-[#718078]">
            <span>Spatial Reference</span>
            <Layers size={15} className="text-[#2563A6]" />
          </div>
          <div className="mt-2 text-lg font-extrabold text-[#2563A6]">
            {assessment.georeferenced ? assessment.crs || 'EPSG:4326' : 'Pixel Space'}
          </div>
          <div className="mt-1 text-[11px] text-[#718078]">
            {assessment.georeferenced ? 'Georeferenced GeoTIFF' : 'Non-georeferenced tile'}
          </div>
        </Card>
      </div>

      {/* 4 Damage Category Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {DAMAGE_TIERS.map((tier) => {
          const meta = DAMAGE_META[tier];
          const count =
            tier === 'no-damage'
              ? assessment.no_damage_count
              : tier === 'minor-damage'
                ? assessment.minor_damage_count
                : tier === 'major-damage'
                  ? assessment.major_damage_count
                  : assessment.destroyed_count;
          const area = assessment.pixel_areas?.[tier] ?? 0;
          return (
            <Card key={tier} className="p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-[#263A36]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#718078]">
                  {assessment.total_buildings > 0
                    ? `${((count / assessment.total_buildings) * 100).toFixed(1)}%`
                    : '0.0%'}
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#174A73]">{count}</div>
              <div className="mt-0.5 text-[11px] text-[#718078]">
                {area.toLocaleString()} px² footprint area
              </div>
            </Card>
          );
        })}
      </div>

      {/* Structural Damage Composition & Pixel Area Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Building Damage Composition</CardTitle>
              <CardDescription>Proportional distribution across detected building polygons</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex justify-center">
            <DonutChart
              slices={DAMAGE_TIERS.map((tier) => ({
                label: DAMAGE_META[tier].label,
                color: DAMAGE_META[tier].color,
                value:
                  tier === 'no-damage'
                    ? assessment.no_damage_count
                    : tier === 'minor-damage'
                      ? assessment.minor_damage_count
                      : tier === 'major-damage'
                        ? assessment.major_damage_count
                        : assessment.destroyed_count,
              }))}
              centerLabel="Detected"
              centerValue={assessment.total_buildings.toLocaleString()}
              size={168}
            />
          </CardContent>
        </Card>

        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Footprint Pixel Area by Damage Class</CardTitle>
              <CardDescription>Predicted roof/footprint area (px²) per classification tier</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <BarList
              data={DAMAGE_TIERS.map((tier) => ({
                label: DAMAGE_META[tier].label,
                color: DAMAGE_META[tier].color,
                value: assessment.pixel_areas?.[tier] ?? 0,
              }))}
              unit=" px²"
            />
          </CardContent>
        </Card>
      </div>

      <SatelliteComparisonViewer
        title="Satellite Imagery & Prediction Layer Comparison"
        leftLabel="Pre-Disaster RGB"
        leftSrc={resolveApiUrl(assessment.images.pre)}
        rightLabel="AI Damage Overlay"
        rightSrc={resolveApiUrl(assessment.images.overlay)}
        extraRightLayers={[
          {
            id: 'post',
            label: 'Post-Disaster RGB',
            src: resolveApiUrl(assessment.images.post),
          },
          {
            id: 'confidence',
            label: 'Localization Confidence',
            src: resolveApiUrl(assessment.images.confidence),
          },
        ]}
      />

      <Card accent="green">
        <CardHeader>
          <div>
            <CardTitle>Interactive Building Polygon Map</CardTitle>
            <CardDescription>
              Click any detected footprint to inspect classification, confidence, and area.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <InteractiveDamageMap
            assessment={assessment}
            geojson={geojson}
            loading={detailQuery.isLoading}
            selectedBuildingId={selectedBuildingId}
            onSelectBuilding={setSelectedBuildingId}
            heightClassName="h-[460px]"
          />
        </CardContent>
      </Card>

      {/* Building Detail Panel & Table */}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Building Detail Panel</CardTitle>
              <CardDescription>Selected polygon diagnostics</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {selectedFeature ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-base font-extrabold text-[#174A73]">
                    Building #{selectedFeature.properties.building_id}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-bold"
                    style={{
                      color: DAMAGE_META[selectedFeature.properties.damage_label].textColor,
                      backgroundColor: DAMAGE_META[selectedFeature.properties.damage_label].bgTint,
                      border: `1px solid ${DAMAGE_META[selectedFeature.properties.damage_label].border}`,
                    }}
                  >
                    {DAMAGE_META[selectedFeature.properties.damage_label].label}
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between border-b border-[#E9EEEC] pb-2">
                    <dt className="text-[#718078]">Damage Class ID</dt>
                    <dd className="font-mono font-semibold text-[#263A36]">
                      {selectedFeature.properties.damage_class}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-[#E9EEEC] pb-2">
                    <dt className="text-[#718078]">Localization Confidence</dt>
                    <dd className="font-mono font-bold text-[#2563A6]">
                      {(selectedFeature.properties.loc_confidence * 100).toFixed(2)}%
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-[#E9EEEC] pb-2">
                    <dt className="text-[#718078]">Footprint Area</dt>
                    <dd className="font-mono font-semibold text-[#263A36]">
                      {selectedFeature.properties.area_pixels.toLocaleString()} px²
                    </dd>
                  </div>
                  {selectedFeature.properties.centroid_px && (
                    <div className="flex justify-between">
                      <dt className="text-[#718078]">Pixel Centroid</dt>
                      <dd className="font-mono text-[#718078]">
                        ({selectedFeature.properties.centroid_px[0]},{' '}
                        {selectedFeature.properties.centroid_px[1]})
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <p className="text-xs text-[#718078]">
                Select a polygon on the map or click a building row to inspect details.
              </p>
            )}
          </CardContent>
        </Card>

        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>Detected Building Footprints ({filteredFeatures.length})</CardTitle>
              <CardDescription>Filter by damage tier or click a row to inspect</CardDescription>
            </div>
            <Select
              aria-label="Filter buildings by damage tier"
              value={damageFilter}
              onChange={(e) => setDamageFilter(e.target.value as 'all' | DamageLabel)}
              className="w-48"
            >
              <option value="all">All Tiers ({features.length})</option>
              <option value="no-damage">No Damage ({assessment.no_damage_count})</option>
              <option value="minor-damage">Minor Damage ({assessment.minor_damage_count})</option>
              <option value="major-damage">Major Damage ({assessment.major_damage_count})</option>
              <option value="destroyed">Destroyed ({assessment.destroyed_count})</option>
            </Select>
          </CardHeader>
          <CardContent>
            <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="Detected buildings table">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[#FFFFFF]">
                  <tr className="border-b border-[#DFE7E3] text-[11px] uppercase text-[#718078]">
                    <th scope="col" className="py-2.5 pr-3">ID</th>
                    <th scope="col" className="py-2.5 pr-3">Category</th>
                    <th scope="col" className="py-2.5 pr-3">Confidence</th>
                    <th scope="col" className="py-2.5 pr-3">Area (px²)</th>
                    <th scope="col" className="py-2.5">Centroid (px)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EEEC]">
                  {filteredFeatures.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#718078]">
                        No buildings match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredFeatures.slice(0, 250).map((f) => {
                      const p = f.properties;
                      const meta = DAMAGE_META[p.damage_label];
                      const isSel = p.building_id === selectedBuildingId;
                      return (
                        <tr
                          key={p.building_id}
                          onClick={() => setSelectedBuildingId(p.building_id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#EAF4FC]' : 'hover:bg-[#F3F8FD]'
                          }`}
                        >
                          <td className="py-2.5 pr-3 font-mono font-bold text-[#2563A6]">
                            #{p.building_id}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className="inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                              style={{ color: meta.textColor, backgroundColor: meta.bgTint }}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#263A36]">
                            {(p.loc_confidence * 100).toFixed(2)}%
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[#263A36]">
                            {p.area_pixels.toLocaleString()}
                          </td>
                          <td className="py-2.5 font-mono text-[#718078]">
                            {p.centroid_px ? `${p.centroid_px[0]}, ${p.centroid_px[1]}` : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
