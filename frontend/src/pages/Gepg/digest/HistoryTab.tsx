// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: every run and what happened to each message
// └──────────────────────────────────────────────────────────────────────────┘

import { Fragment, useEffect, useState } from 'react';
import Badge from '../../../components/ui/badge/Badge';
import Button from '../../../components/ui/button/Button';
import { digestApi, type DigestDelivery, type DigestRun } from '../../../api/digest';
import { formatDateTime } from '../../../utils/format';
import LoadError, { toFailure, type LoadFailure } from './LoadError';

const TH = 'px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300';
const STATUS_COLOR = { SENT: 'success', FAILED: 'error', SKIPPED: 'light' } as const;

function Deliveries({ rows }: { rows: DigestDelivery[] }) {
  return (
    <table className="min-w-full text-xs">
      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.map((d) => (
          <tr key={d.id}>
            <td className="px-3 py-1.5 text-gray-800 dark:text-white/90">{d.recipient_name}</td>
            <td className="px-3 py-1.5 uppercase text-gray-500 dark:text-gray-400">{d.channel}</td>
            <td className="px-3 py-1.5 text-gray-500 dark:text-gray-400">{d.address ?? '—'}</td>
            <td className="px-3 py-1.5"><Badge color={STATUS_COLOR[d.status]} size="sm">{d.status}</Badge></td>
            <td className="px-3 py-1.5 text-gray-600 dark:text-gray-300">
              {d.error ?? d.subject ?? d.message ?? ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function HistoryTab() {
  const [runs, setRuns] = useState<DigestRun[]>([]);
  const [tests, setTests] = useState<DigestDelivery[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadFailure | null>(null);

  const load = () => {
    setLoading(true);
    digestApi
      .history(page)
      .then((res) => {
        setRuns(res.data.data.runs);
        setTests(res.data.data.tests);
        setPages(res.data.data.pagination.pages);
        setLoadError(null);
      })
      .catch((err) => setLoadError(toFailure(err)))
      .finally(() => setLoading(false));
  };

  useEffect(load, [page]);

  return (
    <div className="space-y-6">
      {loadError && <LoadError failure={loadError} onRetry={load} />}
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="bg-gray-100 dark:bg-white/[0.05]">
              <th className={TH}>Sent</th>
              <th className={TH}>How</th>
              <th className={TH}>Recipients</th>
              <th className={TH}>Delivered</th>
              <th className={TH}>Failed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {loading && <tr><td colSpan={5} className="px-4 py-4 text-center text-sm text-gray-400">Loading…</td></tr>}
            {!loading && !loadError && runs.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-400">Nothing has been sent yet.</td></tr>}
            {runs.map((r) => (
              <Fragment key={r.id}>
                <tr onClick={() => setOpen(open === r.id ? null : r.id)} className="cursor-pointer odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                  <td className="px-3 py-2 text-sm text-gray-800 dark:text-white/90">{formatDateTime(r.started_at)}</td>
                  <td className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">{r.trigger_kind === 'schedule' ? 'Scheduled' : `By ${r.triggered_by ?? 'someone'}`}</td>
                  <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">{r.recipients}</td>
                  <td className="px-3 py-2 text-sm text-green-700 dark:text-green-400">{r.sent}</td>
                  <td className={`px-3 py-2 text-sm ${r.failed ? 'font-medium text-red-600 dark:text-red-400' : 'text-gray-500'}`}>{r.failed}</td>
                </tr>
                {open === r.id && (
                  <tr>
                    <td colSpan={5} className="bg-gray-50 px-3 py-2 dark:bg-white/[0.02]">
                      {(r.deliveries ?? []).length ? <Deliveries rows={r.deliveries ?? []} /> : <p className="text-xs text-gray-500">No messages were sent.</p>}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {pages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="text-gray-500">Page {page} of {pages}</span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </div>

      {tests.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-medium text-gray-800 dark:text-white/90">Single sends (tests)</h4>
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <Deliveries rows={tests} />
          </div>
        </div>
      )}
    </div>
  );
}
