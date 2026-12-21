import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { AlertTriangle, Download, MapPin, PlusCircle } from 'lucide-react';
import { InteractiveDamageMap } from '../components/map/InteractiveDamageMap';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
} from '../components/ui/primitives';
import { DAMAGE_META } from '../constants/damage';
import { useAssessmentDetailQuery, useAssessmentsQuery } from '../hooks/useTerraShieldQueries';
import { downloadBinaryArtifact } from '../services/api';

export function InteractiveMapPage() {
  const navigate = useNavigate();
  const assessmentsQuery = useAssessmentsQuery(100);
  const assessments = assessmentsQuery.data?.assessments ?? [];

  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const effectiveId =
    selectedId && assessments.some((a) => a.id === selectedId)
      ? selectedId
      : assessments[0]?.id;

  const detailQuery = useAssessmentDetailQuery(effectiveId);
  const activeAssessment =
    detailQuery.data?.assessment ?? assessments.find((a) => a.id === effectiveId);
  const activeGeoJson = detailQuery.data?.geojson ?? null;

  const [selectedBuildingId, setSelectedBuildingId] = useState<number | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedBuildingId(activeGeoJson?.features[0]?.properties.building_id ?? null);
  }, [activeAssessment?.id, activeGeoJson]);

  const selectedFeature = useMemo(
    () =>
      activeGeoJson?.features.find((f) => f.properties.building_id === selectedBuildingId) ?? null,
    [activeGeoJson, selectedBuildingId]
  );

  const handleExport = async () => {
    if (!activeAssessment) return;
    setExportError(null);
    try {
      await downloadBinaryArtifact(
        `${activeAssessment.geojson_url}?download=true`,
        `${activeAssessment.id}.geojson`
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'GeoJSON export failed.');
    }
  };

  if (assessmentsQuery.isLoading && !activeAssessment) {
    return (
      <Card className="p-8 text-center text-sm text-[#718078]">
        Loading spatial assessments…
      </Card>
    );
  }

  if (assessmentsQuery.isError) {
    return (
      <div className="rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-4 text-xs text-[#9E2A27]">
        Failed to load assessments:{' '}
        {assessmentsQuery.error instanceof Error
          ? assessmentsQuery.error.message
          : 'Backend unreachable.'}
      </div>
    );
  }

  if (!activeAssessment) {
    return (
      <Card accent="blue" className="p-10 text-center">
        <MapPin size={32} className="mx-auto text-[#2563A6]" />
        <h2 className="mt-3 text-lg font-bold text-[#174A73]">No Geospatial Assessments Yet</h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#718078]">
          Run a disaster assessment to visualize building damage polygons on OpenStreetMap or
          calibrated pixel-space tiles.
        </p>
        <Button variant="primary" className="mt-4" onClick={() => navigate('/assessments/new')}>
          <PlusCircle size={15} /> New Assessment
        </Button>
      </Card>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2563A6]">
            Geospatial Explorer
          </div>
          <h1 className="text-2xl font-extrabold text-[#174A73]">Interactive Damage Map</h1>
          <p className="text-xs text-[#718078]">
            Active scene: <b className="text-[#263A36]">{activeAssessment.event_name}</b> (
            {activeAssessment.id})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {assessments.length > 0 && (
            <Select
              aria-label="Choose assessed scene"
              value={activeAssessment.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-64"
            >
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.event_name} ({a.id})
                </option>
              ))}
            </Select>
          )}
          <Button variant="secondary" onClick={handleExport}>
            <Download size={14} /> Download GeoJSON
          </Button>
        </div>
      </div>

      {(exportError || detailQuery.isError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]"
        >
          <AlertTriangle size={15} />
          <span>
            {exportError ||
              (detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Failed to load GeoJSON polygons.')}
          </span>
        </div>
      )}

      <InteractiveDamageMap
        assessment={activeAssessment}
        geojson={activeGeoJson}
        loading={detailQuery.isLoading}
        selectedBuildingId={selectedBuildingId}
        onSelectBuilding={setSelectedBuildingId}
        heightClassName="h-[560px]"
      />

      {selectedFeature && (
        <Card accent="green">
          <CardHeader>
            <div>
              <CardTitle>
                Selected Polygon · Building #{selectedFeature.properties.building_id}
              </CardTitle>
              <CardDescription>
                Direct feature attributes from {activeAssessment.id} GeoJSON output
              </CardDescription>
            </div>
            <span
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={{
                color: DAMAGE_META[selectedFeature.properties.damage_label].textColor,
                backgroundColor: DAMAGE_META[selectedFeature.properties.damage_label].bgTint,
              }}
            >
              {DAMAGE_META[selectedFeature.properties.damage_label].label}
            </span>
          </CardHeader>
          <CardContent className="grid gap-4 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[#718078]">Localization Confidence</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#2563A6]">
                {(selectedFeature.properties.loc_confidence * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[#718078]">Polygon Area</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#263A36]">
                {selectedFeature.properties.area_pixels.toLocaleString()} px²
              </div>
            </div>
            <div>
              <div className="text-[#718078]">Coordinate Space</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#276749]">
                {activeAssessment.georeferenced ? 'EPSG:4326 (WGS84)' : 'Pixel Space'}
              </div>
            </div>
            <div>
              <div className="text-[#718078]">Centroid (px)</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#718078]">
                {selectedFeature.properties.centroid_px
                  ? `${selectedFeature.properties.centroid_px[0]}, ${selectedFeature.properties.centroid_px[1]}`
                  : '—'}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
