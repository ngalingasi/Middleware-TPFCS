// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Reports page: pick a report, set the filters, read it, download it
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import Button from '../../components/ui/button/Button';
import Label from '../../components/form/Label';
import GepgDatePicker from '../../components/form/GepgDatePicker';
import SimpleBarChart from '../../components/gepg/SimpleBarChart';
import { toast } from '../../components/tpfcs/Toast';
import { reportsApi, type Report, type ReportCatalog, type ReportColumn } from '../../api/reports';
import { gepgErrorMessage } from '../../utils/gepgError';
import { formatDate, formatDateTime } from '../../utils/format';

const select = 'h-9 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';
const TH = 'px-3 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const PRESETS: Array<{ label: string; range: () => [string, string] }> = [
  { label: 'Today', range: () => [daysAgo(0), daysAgo(0)] },
  { label: 'Yesterday', range: () => [daysAgo(1), daysAgo(1)] },
  { label: 'Last 7 days', range: () => [daysAgo(6), daysAgo(0)] },
  { label: 'Last 30 days', range: () => [daysAgo(29), daysAgo(0)] },
  { label: 'This month', range: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), daysAgo(0)]; } },
  { label: 'Last month', range: () => { const n = new Date(); return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]; } },
];

function cellText(column: ReportColumn, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (column.type === 'money') return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (column.type === 'int') return Number(value).toLocaleString('en-US');
  if (column.type === 'date') return formatDate(String(value));
  if (column.type === 'datetime') return formatDateTime(String(value));
  return String(value);
}

export default function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<ReportCatalog | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState('');

  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(daysAgo(0));
  const [date, setDate] = useState(() => searchParams.get('date') ?? daysAgo(1));
  const [groupBy, setGroupBy] = useState('day');
  const [systemId, setSystemId] = useState('');
  const [status, setStatus] = useState('');

  const id = searchParams.get('report') ?? 'collections';
  const info = catalog?.reports.find((r) => r.id === id);

  useEffect(() => {
    reportsApi.catalog().then((res) => setCatalog(res.data.data)).catch((err) => setError(gepgErrorMessage(err, 'Could not load the reports')));
  }, []);

  // the statement is for one billing system, so the first one is chosen until the person picks
  useEffect(() => {
    if (id === 'statement' && !systemId && catalog?.systems[0]) setSystemId(String(catalog.systems[0].id));
  }, [id, systemId, catalog]);

  const params = useMemo(() => {
    const f = info?.filters ?? [];
    return {
      from: f.includes('range') ? from : undefined,
      to: f.includes('range') ? to : undefined,
      date: f.includes('date') ? date : undefined,
      groupBy: f.includes('groupBy') ? groupBy : undefined,
      systemId: f.includes('system') ? systemId : undefined,
      status: f.includes('status') ? status : undefined,
    };
  }, [info, from, to, date, groupBy, systemId, status]);

  useEffect(() => {
    if (!info) return;
    if (id === 'statement' && !systemId) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      reportsApi
        .run(id, params)
        .then((res) => setReport(res.data.data))
        .catch((err) => { setReport(null); setError(gepgErrorMessage(err, 'Could not make the report')); })
        .finally(() => setLoading(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [id, info, params, systemId]);

  const download = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setDownloading(format);
    try {
      await reportsApi.download(id, params, format);
    } catch (err) {
      toast.error('Could not download', gepgErrorMessage(err));
    } finally {
      setDownloading('');
    }
  };

  // the chart shows the main currency; a second currency is in the table
  const chart = useMemo(() => {
    if (!report?.chart || report.rows.length === 0) return null;
    const { labelKey, valueKey } = report.chart;
    const currency = report.rows.find((r) => r.currency)?.currency;
    const rows = report.rows.filter((r) => !r.currency || r.currency === currency);
    return {
      categories: rows.map((r) => (labelKey === 'grp' && /^\d{4}-\d{2}-\d{2}$/.test(String(r[labelKey])) ? formatDate(String(r[labelKey])).slice(0, 6) : String(r[labelKey]))),
      values: rows.map((r) => Number(r[valueKey])),
      currency: String(currency ?? ''),
      mixed: new Set(report.rows.map((r) => r.currency).filter(Boolean)).size > 1,
    };
  }, [report]);

  const f = info?.filters ?? [];

  return (
    <div>
      <PageMeta title="Reports | Tanzania Police Force Corporation Sole" description="Collections, unpaid bills and reconciliation reports" />
      <PageBreadcrumb pageTitle="Reports" />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <div className="space-y-1 rounded-2xl border border-gray-200 bg-white p-2 dark:border-gray-800 dark:bg-white/[0.03]">
          {(catalog?.reports ?? []).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSearchParams({ report: r.id }, { replace: true })}
              className={`w-full rounded-xl px-3 py-2 text-left ${id === r.id ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-gray-50 dark:hover:bg-white/[0.04]'}`}
            >
              <p className={`text-sm font-medium ${id === r.id ? 'text-brand-700 dark:text-brand-400' : 'text-gray-800 dark:text-white/90'}`}>{r.title}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{r.description}</p>
            </button>
          ))}
        </div>

        <div className="min-w-0 space-y-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {f.includes('range') && (
                <>
                  <div><Label>From</Label><GepgDatePicker value={from} onChange={(v) => v && setFrom(v)} placeholder="From" /></div>
                  <div><Label>To</Label><GepgDatePicker value={to} onChange={(v) => v && setTo(v)} placeholder="To" /></div>
                </>
              )}
              {f.includes('date') && (
                <div><Label>Payments of the day</Label><GepgDatePicker value={date} onChange={(v) => v && setDate(v)} placeholder="Day" /></div>
              )}
              {f.includes('groupBy') && (
                <div>
                  <Label>Group by</Label>
                  <select className={select} value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                    {Object.entries(catalog?.groups ?? {}).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </div>
              )}
              {f.includes('system') && (
                <div>
                  <Label>Billing system</Label>
                  <select className={select} value={systemId} onChange={(e) => setSystemId(e.target.value)}>
                    {id !== 'statement' && <option value="">All billing systems</option>}
                    {(catalog?.systems ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} - {s.name}</option>)}
                  </select>
                </div>
              )}
              {f.includes('status') && (
                <div>
                  <Label>Status</Label>
                  <select className={select} value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Any status</option>
                    {['PENDING', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED', 'EXPIRED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              )}
            </div>
            {f.includes('range') && (
              <div className="mt-3 flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => { const [a, b] = p.range(); setFrom(a); setTo(b); }}
                    className="rounded-full border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">{error}</p>}

          <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
              <div>
                <h3 className="text-base font-medium text-gray-800 dark:text-white/90">{report?.title ?? info?.title ?? 'Report'}</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">{report?.subtitle ?? (loading ? 'Making the report…' : '')}</p>
              </div>
              <div className="flex gap-2">
                {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => (
                  <Button key={fmt} size="sm" variant="outline" onClick={() => download(fmt)} disabled={!report || !!downloading}>
                    {downloading === fmt ? 'Preparing…' : fmt === 'xlsx' ? 'Excel' : fmt.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>

            {chart && (
              <div className="border-b border-gray-100 p-4 dark:border-gray-800">
                <SimpleBarChart categories={chart.categories} values={chart.values} name={report?.columns.find((c) => c.key === report.chart?.valueKey)?.label ?? 'Amount'} horizontal={chart.categories.length > 10 && report?.chart?.labelKey !== 'grp'} />
                {chart.mixed && <p className="text-xs text-gray-500">The chart shows {chart.currency}; the other currencies are in the table.</p>}
              </div>
            )}

            {report?.note && <p className="border-b border-gray-100 px-4 py-2 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">{report.note}</p>}

            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-gray-100 dark:bg-white/[0.05]">
                    {(report?.columns ?? []).map((c) => (
                      <th key={c.key} className={`${TH} ${c.type === 'int' || c.type === 'money' ? 'text-right' : 'text-left'}`}>{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {!loading && report && report.rows.length === 0 && (
                    <tr><td colSpan={report.columns.length} className="px-4 py-8 text-center text-sm text-gray-400">Nothing to show for these filters.</td></tr>
                  )}
                  {(report?.rows ?? []).map((row, i) => (
                    <tr key={i} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                      {report!.columns.map((c) => (
                        <td key={c.key} className={`whitespace-nowrap px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 ${c.type === 'int' || c.type === 'money' ? 'text-right tabular-nums' : ''}`}>
                          {cellText(c, row[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {report?.totals && (
                    <tr className="bg-gray-100 font-semibold dark:bg-white/[0.06]">
                      {report.columns.map((c, i) => (
                        <td key={c.key} className={`px-3 py-2 text-sm text-gray-800 dark:text-white/90 ${c.type === 'int' || c.type === 'money' ? 'text-right tabular-nums' : ''}`}>
                          {c.key in report.totals! ? cellText(c, report.totals![c.key] as number) : i === 0 ? 'Total' : ''}
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {report && report.rows.length >= 20000 && <p className="p-3 text-xs text-amber-700">Only the first 20,000 rows are shown and downloaded; narrow the dates.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
