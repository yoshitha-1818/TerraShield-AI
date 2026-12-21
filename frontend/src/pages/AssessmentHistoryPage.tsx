import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Map as MapIcon,
  PlusCircle,
  Search,
  Trash2,
} from 'lucide-react';
import {
  DISASTER_CATEGORIES,
  formatUtcDate,
  severityVariant,
} from '../constants/damage';
import {
  useAssessmentsQuery,
  useDeleteAssessmentMutation,
} from '../hooks/useTerraShieldQueries';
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
  Input,
  Select,
} from '../components/ui/primitives';

type SortKey = 'created_at' | 'event_name' | 'total_buildings' | 'damaged_percentage' | 'severity';
type SortDir = 'ascending' | 'descending';

const COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const PAGE_SIZE = 8;

export function AssessmentHistoryPage() {
  const navigate = useNavigate();
  const assessmentsQuery = useAssessmentsQuery(100);
  const deleteMutation = useDeleteAssessmentMutation();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortDir, setSortDir] = useState<SortDir>('descending');
  const [pageIdx, setPageIdx] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const assessments = assessmentsQuery.data?.assessments ?? [];

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = assessments.filter((a) => {
      const matchesQ =
        !q ||
        a.event_name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.disaster_type.toLowerCase().includes(q);
      const matchesCat = categoryFilter === 'all' || a.disaster_type === categoryFilter;
      const matchesSev = severityFilter === 'all' || a.severity === severityFilter;
      return matchesQ && matchesCat && matchesSev;
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'total_buildings' || sortKey === 'damaged_percentage') {
        return factor * (a[sortKey] - b[sortKey]);
      }
      if (sortKey === 'created_at') {
        return factor * (Date.parse(a.created_at) - Date.parse(b.created_at));
      }
      return factor * COLLATOR.compare(a[sortKey], b[sortKey]);
    });
  }, [assessments, search, categoryFilter, severityFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages);
  const pagedRows = filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const selectedDetail: AssessmentRecord | null =
    assessments.find((a) => a.id === detailId) ?? pagedRows[0] ?? null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'ascending' ? 'descending' : 'ascending'));
    } else {
      setSortKey(key);
      setSortDir(key === 'event_name' ? 'ascending' : 'descending');
    }
    setPageIdx(1);
  };

  const handleDelete = async (id: string) => {
    setActionErr(null);
    if (!window.confirm(`Delete assessment ${id} and its stored artifacts?`)) return;
    try {
      await deleteMutation.mutateAsync(id);
      if (detailId === id) setDetailId(null);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Failed to delete assessment.');
    }
  };

  const handlePdf = async (a: AssessmentRecord) => {
    setActionErr(null);
    try {
      await downloadBinaryArtifact(a.report_url, `TerraShield_Report_${a.id}.pdf`);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'PDF download failed.');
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
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#276749]">
            Persisted SQLite Archive
          </div>
          <h1 className="text-2xl font-extrabold text-[#174A73]">Assessment History</h1>
          <p className="text-sm text-[#718078]">
            Search, filter, sort, inspect, or export completed AI disaster assessments.
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/assessments/new')}>
          <PlusCircle size={15} /> New Assessment
        </Button>
      </div>

      <Card accent="blue" className="p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">
          <div className="relative">
            <Search size={15} className="absolute top-3 left-3 text-[#718078]" />
            <Input
              aria-label="Search assessments"
              placeholder="Search event name, ID, or disaster type…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageIdx(1);
              }}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter by disaster category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPageIdx(1);
            }}
          >
            <option value="all">All Categories</option>
            {DISASTER_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPageIdx(1);
            }}
          >
            <option value="all">All Severities</option>
            <option value="CATASTROPHIC">CATASTROPHIC</option>
            <option value="HIGH">HIGH</option>
            <option value="MODERATE">MODERATE</option>
            <option value="LOW / MINIMAL">LOW / MINIMAL</option>
          </Select>
        </div>
      </Card>

      {(actionErr || assessmentsQuery.isError) && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[#D9534F]/40 bg-[#FCECEC] p-3 text-xs text-[#9E2A27]"
        >
          <AlertTriangle size={15} />
          <span>
            {actionErr ||
              (assessmentsQuery.error instanceof Error
                ? assessmentsQuery.error.message
                : 'Failed to load assessment history.')}
          </span>
        </div>
      )}

      <Card accent="green">
        <CardHeader>
          <div>
            <CardTitle>Stored Assessments ({filteredAndSorted.length})</CardTitle>
            <CardDescription>Click column headers to sort or select any row to inspect details</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {assessmentsQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-[#718078]">Loading history…</div>
          ) : pagedRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#718078]">
              No matching assessments found.
            </div>
          ) : (
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Assessment history table">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <caption className="sr-only">Persisted satellite disaster assessments</caption>
                <thead>
                  <tr className="border-b border-[#DFE7E3] text-[11px] uppercase tracking-wider text-[#718078]">
                    {(
                      [
                        ['event_name', 'Event'],
                        ['created_at', 'Created (UTC)'],
                        ['total_buildings', 'Buildings'],
                        ['damaged_percentage', 'Damaged %'],
                        ['severity', 'Severity'],
                      ] as Array<[SortKey, string]>
                    ).map(([key, label]) => (
                      <th
                        key={key}
                        scope="col"
                        aria-sort={sortKey === key ? sortDir : undefined}
                        className="py-2.5 pr-3 font-semibold"
                      >
                        <button
                          type="button"
                          aria-description="Sortable"
                          onClick={() => toggleSort(key)}
                          className="inline-flex items-center gap-1.5 text-left uppercase hover:text-[#2563A6] focus-visible:outline-2 focus-visible:outline-[#2563A6]"
                        >
                          {label}
                          <ArrowDownUp size={12} aria-hidden="true" />
                        </button>
                      </th>
                    ))}
                    <th scope="col" className="py-2.5 pr-3 font-semibold">Status</th>
                    <th scope="col" className="py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EEEC]">
                  {pagedRows.map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => setDetailId(a.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedDetail?.id === a.id ? 'bg-[#EAF4FC]' : 'hover:bg-[#F3F8FD]'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveApiUrl(a.images.overlay)}
                            alt={`${a.event_name} overlay`}
                            className="h-10 w-10 rounded-lg border border-[#DFE7E3] object-cover"
                          />
                          <div>
                            <div className="font-semibold text-[#263A36]">{a.event_name}</div>
                            <div className="font-mono text-[11px] text-[#718078]">
                              {a.id} · {a.disaster_type}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-[#718078]">{formatUtcDate(a.created_at)}</td>
                      <td className="py-3 pr-3 font-mono font-semibold text-[#2563A6]">
                        {a.total_buildings}
                      </td>
                      <td className="py-3 pr-3 font-bold text-[#276749]">
                        {a.damaged_percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant="emerald">{a.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div
                          className="inline-flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            size="sm"
                            variant="softBlue"
                            onClick={() => navigate(`/results/${encodeURIComponent(a.id)}`)}
                          >
                            <Eye size={13} /> Results
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Open ${a.id} in map`}
                            onClick={() => navigate('/map')}
                          >
                            <MapIcon size={14} className="text-[#276749]" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Download PDF report for ${a.id}`}
                            onClick={() => void handlePdf(a)}
                          >
                            <FileText size={14} className="text-[#2563A6]" />
                          </Button>
                          <Button
                            size="icon"
                            variant="destructive"
                            aria-label={`Delete ${a.id}`}
                            disabled={deleteMutation.isPending}
                            onClick={() => void handleDelete(a.id)}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {filteredAndSorted.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-[#E9EEEC] pt-3 text-xs text-[#718078]">
              <span>
                Page {safePage} of {totalPages} · {filteredAndSorted.length} records
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="softBlue"
                  disabled={safePage <= 1}
                  onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} /> Prev
                </Button>
                <Button
                  size="sm"
                  variant="softBlue"
                  disabled={safePage >= totalPages}
                  onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
                >
                  Next <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedDetail && (
        <Card accent="blue">
          <CardHeader>
            <div>
              <CardTitle>Assessment Details · {selectedDetail.event_name}</CardTitle>
              <CardDescription>{selectedDetail.model_version}</CardDescription>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={() => navigate(`/results/${encodeURIComponent(selectedDetail.id)}`)}
            >
              View Full Results
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-[#718078]">Destroyed / Major / Minor / None</span>
              <div className="mt-1 font-mono font-bold text-[#263A36]">
                {selectedDetail.destroyed_count} / {selectedDetail.major_damage_count} /{' '}
                {selectedDetail.minor_damage_count} / {selectedDetail.no_damage_count}
              </div>
            </div>
            <div>
              <span className="text-[#718078]">Resolution &amp; CRS</span>
              <div className="mt-1 font-mono text-[#263A36]">
                {selectedDetail.image_width}×{selectedDetail.image_height} px ·{' '}
                {selectedDetail.georeferenced ? selectedDetail.crs : 'Pixel space'}
              </div>
            </div>
            <div>
              <span className="text-[#718078]">Mean Confidence &amp; Threshold</span>
              <div className="mt-1 font-mono font-semibold text-[#276749]">
                {(selectedDetail.mean_loc_confidence * 100).toFixed(2)}% @{' '}
                {selectedDetail.loc_threshold.toFixed(2)}
              </div>
            </div>
            <div>
              <span className="text-[#718078]">Inference Runtime</span>
              <div className="mt-1 font-mono font-semibold text-[#2563A6]">
                {(selectedDetail.inference_time_ms / 1000).toFixed(2)}s
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </motion.div>
  );
}
