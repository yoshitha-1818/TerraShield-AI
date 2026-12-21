import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  PlusCircle,
} from 'lucide-react';
import {
  exportAssessmentCsv,
  formatUtcDate,
  severityVariant,
} from '../constants/damage';
import { useAssessmentsQuery } from '../hooks/useTerraShieldQueries';
import { downloadBinaryArtifact, resolveApiUrl } from '../services/api';
import type { AssessmentRecord } from '../types/api';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/primitives';

export function ReportsPage() {
  const navigate = useNavigate();
  const assessmentsQuery = useAssessmentsQuery(100);
  const assessments = assessmentsQuery.data?.assessments ?? [];

  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);

  const handlePdf = async (a: AssessmentRecord) => {
    setDownloadErr(null);
    setBusyId(a.id);
    try {
      await downloadBinaryArtifact(a.report_url, `TerraShield_Report_${a.id}.pdf`);
    } catch (err) {
      setDownloadErr(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleGeoJson = async (a: AssessmentRecord) => {
    setDownloadErr(null);
    setBusyId(a.id);
    try {
      await downloadBinaryArtifact(`${a.geojson_url}?download=true`, `${a.id}.geojson`);
    } catch (err) {
      setDownloadErr(err instanceof Error ? err.message : 'GeoJSON download failed.');
    } finally {
      setBusyId(null);
    }
  };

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
            Export &amp; Compliance Center
          </div>
          <h1 className="text-2xl font-extrabold text-[#174A73]">Disaster Impact Reports</h1>
          <p className="text-sm text-[#718078]">
            Generate downloadable PDF reports, CSV building statistics, and GeoJSON vector outputs
            strictly from completed backend assessments.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/assessments/new')}>
          <PlusCircle size={15} /> New Assessment
        </Button>
      </div>

      {(downloadErr || assessmentsQuery.isError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3.5 text-xs text-[#9E2A27]"
        >
          <AlertTriangle size={16} />
          <span>
            {downloadErr ||
              (assessmentsQuery.error instanceof Error
                ? assessmentsQuery.error.message
                : 'Failed to load completed assessments.')}
          </span>
        </div>
      )}

      {assessmentsQuery.isLoading ? (
        <Card className="p-8 text-center text-sm text-[#718078]">Loading completed reports…</Card>
      ) : assessments.length === 0 ? (
        <Card accent="blue" className="p-10 text-center">
          <FileText size={32} className="mx-auto text-[#2563A6]" />
          <h2 className="mt-3 text-lg font-bold text-[#174A73]">No Completed Assessments to Report</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#718078]">
            Reports are never fabricated. Submit a satellite image pair first to unlock PDF, CSV, and
            GeoJSON downloads.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => navigate('/assessments/new')}>
            <PlusCircle size={15} /> Create Assessment
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {assessments.map((a, idx) => (
            <Card
              key={a.id}
              accent={idx % 2 === 0 ? 'blue' : 'green'}
              className="flex flex-col justify-between overflow-hidden"
            >
              <CardHeader>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#2563A6]">{a.id}</span>
                    <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                  </div>
                  <CardTitle className="mt-1.5 truncate">{a.event_name}</CardTitle>
                  <CardDescription className="capitalize">
                    {a.disaster_type} · {formatUtcDate(a.created_at)}
                  </CardDescription>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  <img
                    src={resolveApiUrl(a.images.pre)}
                    alt={`${a.event_name} pre`}
                    className="h-20 w-full rounded-lg border border-[#DFE7E3] object-cover"
                  />
                  <img
                    src={resolveApiUrl(a.images.post)}
                    alt={`${a.event_name} post`}
                    className="h-20 w-full rounded-lg border border-[#DFE7E3] object-cover"
                  />
                  <img
                    src={resolveApiUrl(a.images.overlay)}
                    alt={`${a.event_name} overlay`}
                    className="h-20 w-full rounded-lg border border-[#DFE7E3] object-cover"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#DFE7E3] bg-[#F6F8F7] p-2.5 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-[#718078]">Buildings</div>
                    <div className="font-bold text-[#174A73]">{a.total_buildings}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#718078]">Damaged</div>
                    <div className="font-bold text-[#F08A45]">{a.damaged_percentage.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#718078]">Spatial</div>
                    <div className="inline-flex items-center gap-1 font-bold text-[#276749]">
                      <MapPin size={11} />
                      {a.georeferenced ? 'WGS84' : 'Pixel'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === a.id}
                    onClick={() => void handlePdf(a)}
                  >
                    <FileText size={13} /> PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => exportAssessmentCsv(a)}
                  >
                    <FileSpreadsheet size={13} /> CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="softBlue"
                    disabled={busyId === a.id}
                    onClick={() => void handleGeoJson(a)}
                  >
                    <Download size={13} /> GeoJSON
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </motion.div>
  );
}
