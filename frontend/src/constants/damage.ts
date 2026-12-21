import type { AssessmentRecord, DamageLabel, LocalAssessmentDossier } from '../types/api';

export const TERRASHIELD_PALETTE = {
  primaryBlue: '#2563A6',
  oceanBlue: '#174A73',
  skyBlue: '#69AEE8',
  softBlue: '#EAF4FC',
  paleBlue: '#F3F8FD',
  forestGreen: '#276749',
  emeraldGreen: '#35A879',
  sageGreen: '#8BBFA5',
  softMint: '#E8F4EC',
  paleGreen: '#F2F8F3',
  mainBackground: '#F6F8F7',
  cardBackground: '#FFFFFF',
  cementGrey: '#AEB8B5',
  lightConcrete: '#E9EEEC',
  mainText: '#263A36',
  secondaryText: '#718078',
  borders: '#DFE7E3',
} as const;

export const DAMAGE_META: Record<
  DamageLabel,
  {
    label: string;
    shortLabel: string;
    color: string;
    textColor: string;
    bgTint: string;
    border: string;
    classId: number;
  }
> = {
  'no-damage': {
    label: 'No Damage',
    shortLabel: 'None',
    color: '#35A879',
    textColor: '#276749',
    bgTint: '#E8F4EC',
    border: 'rgba(53, 168, 121, 0.45)',
    classId: 1,
  },
  'minor-damage': {
    label: 'Minor Damage',
    shortLabel: 'Minor',
    color: '#E8B84B',
    textColor: '#8B6510',
    bgTint: '#FDF6E2',
    border: 'rgba(232, 184, 75, 0.5)',
    classId: 2,
  },
  'major-damage': {
    label: 'Major Damage',
    shortLabel: 'Major',
    color: '#F08A45',
    textColor: '#9C4B16',
    bgTint: '#FEF0E6',
    border: 'rgba(240, 138, 69, 0.5)',
    classId: 3,
  },
  destroyed: {
    label: 'Destroyed',
    shortLabel: 'Destroyed',
    color: '#D9534F',
    textColor: '#9E2A27',
    bgTint: '#FCECEC',
    border: 'rgba(217, 83, 79, 0.45)',
    classId: 4,
  },
};

export const DAMAGE_TIERS: DamageLabel[] = [
  'no-damage',
  'minor-damage',
  'major-damage',
  'destroyed',
];

export const DISASTER_CATEGORIES = [
  { value: 'wildfire', label: 'Wildfire' },
  { value: 'hurricane', label: 'Hurricane / Cyclone' },
  { value: 'earthquake', label: 'Earthquake' },
  { value: 'flood', label: 'Flood' },
  { value: 'tornado', label: 'Tornado' },
  { value: 'volcano', label: 'Volcanic Eruption' },
  { value: 'other', label: 'Other' },
];

export function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function severityVariant(severity: string): 'destructive' | 'warning' | 'emerald' {
  const up = severity.toUpperCase();
  if (up.includes('CATASTROPHIC') || up.includes('HIGH')) return 'destructive';
  if (up.includes('MODERATE')) return 'warning';
  return 'emerald';
}

const DOSSIER_KEY = 'terrashield_local_dossiers_v1';

export function loadLocalDossiers(): Record<string, LocalAssessmentDossier> {
  try {
    const raw = localStorage.getItem(DOSSIER_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalAssessmentDossier>) : {};
  } catch {
    return {};
  }
}

export function saveLocalDossier(assessmentId: string, dossier: LocalAssessmentDossier): void {
  const hasValues = Object.values(dossier).some((v) => typeof v === 'string' && v.trim().length > 0);
  if (!hasValues) return;
  try {
    const current = loadLocalDossiers();
    current[assessmentId] = dossier;
    localStorage.setItem(DOSSIER_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage write errors in restricted contexts.
  }
}

export function exportAssessmentCsv(assessment: AssessmentRecord): void {
  const headers = [
    'assessment_id',
    'event_name',
    'disaster_type',
    'created_at_utc',
    'status',
    'severity',
    'total_buildings',
    'no_damage_count',
    'minor_damage_count',
    'major_damage_count',
    'destroyed_count',
    'damaged_buildings',
    'damaged_percentage',
    'mean_loc_confidence',
    'loc_threshold',
    'image_width',
    'image_height',
    'georeferenced',
    'crs',
    'inference_time_ms',
    'model_version',
  ];

  const escapeCsv = (val: unknown): string => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const row = [
    assessment.id,
    assessment.event_name,
    assessment.disaster_type,
    assessment.created_at,
    assessment.status,
    assessment.severity,
    assessment.total_buildings,
    assessment.no_damage_count,
    assessment.minor_damage_count,
    assessment.major_damage_count,
    assessment.destroyed_count,
    assessment.damaged_buildings,
    assessment.damaged_percentage,
    assessment.mean_loc_confidence,
    assessment.loc_threshold,
    assessment.image_width,
    assessment.image_height,
    assessment.georeferenced,
    assessment.crs ?? '',
    assessment.inference_time_ms,
    assessment.model_version,
  ];

  const csvContent = `${headers.join(',')}\n${row.map(escapeCsv).join(',')}\n`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TerraShield_Stats_${assessment.id}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
