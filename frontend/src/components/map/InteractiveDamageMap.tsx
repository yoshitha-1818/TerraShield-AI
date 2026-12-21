import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import {
  CircleMarker,
  ImageOverlay,
  MapContainer,
  Polygon,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import { AlertTriangle, Info, Layers, MapPin } from 'lucide-react';
import { DAMAGE_META, DAMAGE_TIERS } from '../../constants/damage';
import { resolveApiUrl } from '../../services/api';
import type {
  AssessmentGeoJson,
  AssessmentRecord,
  BuildingFeature,
  DamageLabel,
} from '../../types/api';
import { Badge } from '../ui/primitives';

interface Props {
  assessment: AssessmentRecord;
  geojson: AssessmentGeoJson | null;
  loading?: boolean;
  selectedBuildingId: number | null;
  onSelectBuilding: (buildingId: number) => void;
  heightClassName?: string;
}

function FitPixelBounds({ width, height }: { width: number; height: number }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(
      [
        [0, 0],
        [height, width],
      ],
      { padding: [18, 18] }
    );
  }, [map, width, height]);
  return null;
}

function FitGeoBounds({ bounds }: { bounds: [[number, number], [number, number]] }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(bounds, { padding: [22, 22] });
  }, [map, bounds]);
  return null;
}

function toLeafletRings(
  feature: BuildingFeature,
  georeferenced: boolean,
  imageHeight: number
): L.LatLngExpression[][] {
  const rawPolys =
    feature.geometry.type === 'Polygon'
      ? [feature.geometry.coordinates as number[][][]]
      : (feature.geometry.coordinates as number[][][][]);

  const result: L.LatLngExpression[][] = [];
  for (const poly of rawPolys) {
    for (const ring of poly) {
      result.push(
        ring.map(([x, y]) =>
          georeferenced ? ([y, x] as [number, number]) : ([imageHeight - y, x] as [number, number])
        )
      );
    }
  }
  return result;
}

export function InteractiveDamageMap({
  assessment,
  geojson,
  loading = false,
  selectedBuildingId,
  onSelectBuilding,
  heightClassName = 'h-[520px]',
}: Props) {
  const [visibleTiers, setVisibleTiers] = useState<Record<DamageLabel, boolean>>({
    'no-damage': true,
    'minor-damage': true,
    'major-damage': true,
    destroyed: true,
  });
  const [baseMode, setBaseMode] = useState<'osm' | 'esri' | 'none'>('osm');
  const [rasterLayer, setRasterLayer] = useState<'post' | 'overlay' | 'confidence'>('post');
  const [showCenterMarker, setShowCenterMarker] = useState(true);

  const georeferenced = Boolean(
    assessment.georeferenced && geojson?.metadata?.georeferenced && assessment.bounds_wgs84
  );

  const features = geojson?.features ?? [];
  const filteredFeatures = useMemo(
    () => features.filter((f) => visibleTiers[f.properties.damage_label]),
    [features, visibleTiers]
  );

  const w = assessment.image_width;
  const h = assessment.image_height;

  const rasterUrl = resolveApiUrl(
    rasterLayer === 'confidence'
      ? assessment.images.confidence
      : rasterLayer === 'overlay'
        ? assessment.images.overlay
        : assessment.images.post
  );

  const centerPoint = geojson?.metadata?.center_wgs84 ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_290px]">
      <div className="space-y-3">
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            georeferenced
              ? 'border-[#69AEE8]/60 bg-[#EAF4FC] text-[#263A36]'
              : 'border-[#E8B84B]/50 bg-[#FDF6E2] text-[#263A36]'
          }`}
        >
          {georeferenced ? (
            <Info size={16} className="mt-0.5 shrink-0 text-[#2563A6]" />
          ) : (
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#8B6510]" />
          )}
          <div>
            <b className="font-bold text-[#174A73]">
              {georeferenced
                ? `Georeferenced CRS (${assessment.crs || 'GeoTIFF'}) projected to WGS84 (EPSG:4326)`
                : 'Pixel-Space Coordinate Mode (No Geospatial CRS Embedded)'}
            </b>
            <p className="mt-0.5 text-[#718078]">
              {georeferenced
                ? 'Building footprints are projected onto OpenStreetMap / Esri imagery using the GeoTIFF affine transform.'
                : `This scene (${w}×${h} px) has no embedded GPS transform. Polygons are rendered cleanly in pixel coordinates rather than fabricating geographic coordinates.`}
            </p>
          </div>
        </div>

        <div
          className={`relative overflow-hidden rounded-2xl border border-[#DFE7E3] bg-[#E9EEEC] shadow-xs ${heightClassName}`}
        >
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#718078]">
              Loading vectorized GeoJSON footprints...
            </div>
          ) : georeferenced && assessment.bounds_wgs84 ? (
            <MapContainer
              key={`${assessment.id}-geo`}
              bounds={assessment.bounds_wgs84}
              maxZoom={20}
              style={{ height: '100%', width: '100%' }}
            >
              {baseMode === 'osm' && (
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  maxNativeZoom={19}
                  maxZoom={20}
                />
              )}
              {baseMode === 'esri' && (
                <TileLayer
                  attribution="Imagery &copy; Esri"
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  maxNativeZoom={19}
                  maxZoom={20}
                />
              )}
              <ImageOverlay
                url={rasterUrl}
                bounds={assessment.bounds_wgs84}
                opacity={rasterLayer === 'post' ? 0.92 : 0.86}
              />
              <FitGeoBounds bounds={assessment.bounds_wgs84} />

              {showCenterMarker && centerPoint && (
                <CircleMarker
                  center={centerPoint}
                  radius={7}
                  pathOptions={{
                    color: '#FFFFFF',
                    weight: 2.5,
                    fillColor: '#2563A6',
                    fillOpacity: 1,
                  }}
                >
                  <Popup>
                    <div className="text-xs text-[#263A36]">
                      <b className="text-[#174A73]">{assessment.event_name}</b>
                      <div>Center: {centerPoint[0].toFixed(5)}, {centerPoint[1].toFixed(5)}</div>
                      <div>CRS: {assessment.crs || 'EPSG:4326'}</div>
                    </div>
                  </Popup>
                </CircleMarker>
              )}

              {filteredFeatures.map((feat) => {
                const p = feat.properties;
                const meta = DAMAGE_META[p.damage_label];
                const isSel = p.building_id === selectedBuildingId;
                return (
                  <Polygon
                    key={p.building_id}
                    positions={toLeafletRings(feat, true, h)}
                    pathOptions={{
                      color: isSel ? '#174A73' : meta.color,
                      weight: isSel ? 3.2 : 1.8,
                      fillColor: meta.color,
                      fillOpacity: isSel ? 0.72 : 0.42,
                    }}
                    eventHandlers={{
                      click: () => onSelectBuilding(p.building_id),
                    }}
                  >
                    <Tooltip>
                      Building #{p.building_id} · {meta.label} · {(p.loc_confidence * 100).toFixed(1)}%
                    </Tooltip>
                    <Popup>
                      <div className="space-y-1 text-xs text-[#263A36]">
                        <div className="font-bold text-[#174A73]">Building #{p.building_id}</div>
                        <div>Category: {meta.label}</div>
                        <div>Confidence: {(p.loc_confidence * 100).toFixed(2)}%</div>
                        <div>Area: {p.area_pixels.toLocaleString()} px²</div>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}
            </MapContainer>
          ) : (
            <MapContainer
              key={`${assessment.id}-px`}
              crs={L.CRS.Simple}
              bounds={[
                [0, 0],
                [h, w],
              ]}
              minZoom={-2}
              maxZoom={4}
              zoomSnap={0.25}
              style={{ height: '100%', width: '100%' }}
            >
              <ImageOverlay
                url={rasterUrl}
                bounds={[
                  [0, 0],
                  [h, w],
                ]}
              />
              <FitPixelBounds width={w} height={h} />
              {filteredFeatures.map((feat) => {
                const p = feat.properties;
                const meta = DAMAGE_META[p.damage_label];
                const isSel = p.building_id === selectedBuildingId;
                return (
                  <Polygon
                    key={p.building_id}
                    positions={toLeafletRings(feat, false, h)}
                    pathOptions={{
                      color: isSel ? '#174A73' : meta.color,
                      weight: isSel ? 2.8 : 1.6,
                      fillColor: meta.color,
                      fillOpacity: isSel ? 0.68 : 0.36,
                    }}
                    eventHandlers={{
                      click: () => onSelectBuilding(p.building_id),
                    }}
                  >
                    <Tooltip>
                      Building #{p.building_id} · {meta.label} · {(p.loc_confidence * 100).toFixed(1)}%
                    </Tooltip>
                    <Popup>
                      <div className="space-y-1 text-xs text-[#263A36]">
                        <div className="font-bold text-[#174A73]">Building #{p.building_id}</div>
                        <div>Category: {meta.label}</div>
                        <div>Confidence: {(p.loc_confidence * 100).toFixed(2)}%</div>
                        <div>Area: {p.area_pixels.toLocaleString()} px²</div>
                      </div>
                    </Popup>
                  </Polygon>
                );
              })}
            </MapContainer>
          )}
        </div>
      </div>

      {/* Balanced Blue + Green Map Controls */}
      <div className="space-y-4 rounded-2xl border border-[#DFE7E3] border-t-[3px] border-t-[#2563A6] bg-[#FFFFFF] p-4 shadow-[0_6px_22px_rgba(23,74,115,0.05)]">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2563A6]">
            <Layers size={14} /> Layer Controls
          </div>
          <div className="mt-3 space-y-2.5">
            <label className="block text-[11px] font-semibold text-[#718078]">
              Imagery Overlay
              <select
                value={rasterLayer}
                onChange={(e) =>
                  setRasterLayer(e.target.value as 'post' | 'overlay' | 'confidence')
                }
                className="mt-1 h-9 w-full rounded-lg border border-[#DFE7E3] bg-[#FFFFFF] px-2.5 text-xs text-[#263A36] focus:border-[#2563A6] focus:outline-none"
              >
                <option value="post">Post-Disaster RGB</option>
                <option value="overlay">AI Damage Assessment Overlay</option>
                <option value="confidence">Localization Confidence Map</option>
              </select>
            </label>

            {georeferenced && (
              <>
                <label className="block text-[11px] font-semibold text-[#718078]">
                  Base Map Provider
                  <select
                    value={baseMode}
                    onChange={(e) => setBaseMode(e.target.value as 'osm' | 'esri' | 'none')}
                    className="mt-1 h-9 w-full rounded-lg border border-[#DFE7E3] bg-[#FFFFFF] px-2.5 text-xs text-[#263A36] focus:border-[#2563A6] focus:outline-none"
                  >
                    <option value="osm">OpenStreetMap (Light)</option>
                    <option value="esri">Esri World Imagery (Satellite)</option>
                    <option value="none">Uploaded Raster Only</option>
                  </select>
                </label>

                <label className="flex items-center justify-between pt-1 text-xs font-medium text-[#263A36]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} className="text-[#2563A6]" /> Geographic Marker
                  </span>
                  <input
                    type="checkbox"
                    checked={showCenterMarker}
                    onChange={(e) => setShowCenterMarker(e.target.checked)}
                    className="accent-[#2563A6]"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        <div className="border-t border-[#E9EEEC] pt-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#276749]">
            Damage Legend &amp; Filters
          </div>
          <div className="mt-2.5 space-y-2">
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
              return (
                <label
                  key={tier}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-[#DFE7E3] bg-[#F6F8F7] px-2.5 py-1.5 text-xs hover:border-[#69AEE8]"
                >
                  <span className="flex items-center gap-2 font-medium text-[#263A36]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#718078]">{count}</span>
                    <input
                      type="checkbox"
                      checked={visibleTiers[tier]}
                      onChange={(e) =>
                        setVisibleTiers((prev) => ({ ...prev, [tier]: e.target.checked }))
                      }
                      className="accent-[#2563A6]"
                    />
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[#E9EEEC] pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#718078]">Visible Polygons</span>
            <Badge variant="ocean">
              {filteredFeatures.length} / {features.length}
            </Badge>
          </div>
        </div>
      </div>
    </div>
  );
}
