// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Reconciliation list page
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import Badge from '../../components/ui/badge/Badge';
import Button from '../../components/ui/button/Button';
import { Modal } from '../../components/ui/modal';
import { useModal } from '../../hooks/useModal';
import Label from '../../components/form/Label';
import GepgDatePicker from '../../components/form/GepgDatePicker';
import { reconciliationApi } from '../../api/reconciliation';
import type { GepgPagination, ReconciliationRequest, ReconciliationStatus } from '../../types/gepg';
import { toast } from '../../components/tpfcs/Toast';
import { useGepgCodes } from '../../hooks/useGepgCodes';
import { formatDate } from '../../utils/format';
import { gepgErrorMessage } from '../../utils/gepgError';
import { showError } from '../../utils/alert';
import RowActions from '../../components/common/RowActions';

const STATUS_COLOR: Record<ReconciliationStatus, 'success' | 'warning' | 'error' | 'primary'> = {
  PENDING: 'warning',
  PROCESSING: 'primary',
  COMPLETED: 'success',
  FAILED: 'error',
};

export default function ReconciliationListPage() {
  const describeCode = useGepgCodes();
  const navigate = useNavigate();
  const newRequestModal = useModal();
  const [requests, setRequests] = useState<ReconciliationRequest[]>([]);
  const [pagination, setPagination] = useState<GepgPagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [transactionDate, setTransactionDate] = useState('');

  const load = () => {
    setLoading(true);
    reconciliationApi
      .list({ page, limit: 20 })
      .then((res) => {
        setRequests(res.data.data);
        setPagination(res.data.pagination);
      })
      .finally(() => setLoading(false));
  };

  useEffect(load, [page]);

  // GePG answered "try later" (7321) or refused: send the same date again as a new request
  const requestAgain = async (date: string) => {
    setSubmitting(true);
    try {
      await reconciliationApi.submitRequest(date);
      toast.success('Reconciliation requested again', `For ${formatDate(date)}. GePG sends the result to the callback URL.`);
    } catch (err) {
      showError('GePG did not accept the request', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
      load();
    }
  };

  const handleSubmitRequest = async () => {
    if (!transactionDate) {
      showError('Please select a transaction date');
      return;
    }
    setSubmitting(true);
    try {
      await reconciliationApi.submitRequest(transactionDate);
      toast.success('Reconciliation request submitted', 'GePG will send the results asynchronously once processed.');
      newRequestModal.closeModal();
      setTransactionDate('');
      load();
    } catch (err) {
      showError('Failed to submit request', gepgErrorMessage(err));
      load(); // a refused request is still listed, as FAILED with GePG's code
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageMeta title="Reconciliation | Tanzania Police Force Corporation Sole" description="Reconciliation requests and results" />
      <PageBreadcrumb pageTitle="Reconciliation" />

      <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-gray-800">
          <div>
            <h3 className="text-base font-medium text-gray-800 dark:text-white/90">Reconciliation Requests</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Compare GePG's payment records against yours for a given date
            </p>
          </div>
          <Button onClick={newRequestModal.openModal}>+ New Request</Button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="bg-gray-100 dark:bg-white/[0.05]">
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Request ID</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Transaction Date</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Status</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Status Code</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Differences</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-4 text-center text-sm text-gray-400">
                    Loading…
                  </td>
                </tr>
              )}
              {!loading && requests.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-4 text-center text-sm text-gray-400">
                    No reconciliation requests yet
                  </td>
                </tr>
              )}
              {requests.map((r) => (
                <tr key={r.reconciliation_request_id} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                  <td className="px-3 py-2 text-sm">
                    <Link
                      to={`/reconciliation/${r.reconciliation_request_id}`}
                      className="text-brand-600 hover:underline dark:text-brand-400"
                    >
                      {r.reconciliation_request_id}
                    </Link>
                    {r.auto ? <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600 dark:bg-white/10 dark:text-gray-300">automatic</span> : null}
                  </td>
                  <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">{formatDate(r.transaction_date)}</td>
                  <td className="px-3 py-2">
                    <Badge color={STATUS_COLOR[r.status]} size="sm">
                      {r.status}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
                    {r.status_code ?? '—'}
                    {r.status_code && describeCode(r.status_code) && <div className="text-xs">{describeCode(r.status_code)}</div>}
                  </td>
                  <td className="px-3 py-2 text-sm">
                    {r.status !== 'COMPLETED' || r.differences === null || r.differences === undefined ? (
                      <span className="text-gray-400">—</span>
                    ) : r.differences === 0 ? (
                      <span className="text-green-700 dark:text-green-400">None</span>
                    ) : (
                      <Link to={`/reports?report=variance&date=${r.transaction_date}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                        {r.differences} to check
                      </Link>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <RowActions
                      actions={[
                        { label: 'View', onClick: () => navigate(`/reconciliation/${r.reconciliation_request_id}`) },
                        {
                          label: 'Request again',
                          onClick: () => requestAgain(r.transaction_date),
                          hidden: r.status !== 'FAILED',
                          disabled: submitting,
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 p-4 text-sm dark:border-gray-800">
            <span className="text-gray-500 dark:text-gray-400">
              Page {pagination.page} of {pagination.pages}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={newRequestModal.isOpen}
        onClose={newRequestModal.closeModal}
        className="relative w-full max-w-md rounded-3xl bg-white p-6 dark:bg-gray-900"
      >
        <h4 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">New Reconciliation Request</h4>
        <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">
          GePG will process this asynchronously - results appear here once received.
        </p>

        <div className="space-y-4">
          <div>
            <Label>Transaction Date</Label>
            <GepgDatePicker value={transactionDate} onChange={setTransactionDate} placeholder="Select transaction date" />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={newRequestModal.closeModal}>
            Close
          </Button>
          <Button type="button" onClick={handleSubmitRequest} disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit Request'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
