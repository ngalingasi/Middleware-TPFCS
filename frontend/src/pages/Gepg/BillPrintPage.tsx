// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill print page (bill and TISS/SWIFT transfer bill)
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import BillDocument from '../../components/gepg/print/BillDocument';
import { billsApi } from '../../api/bills';
import type { Payment, PrintBillDocument } from '../../types/gepg';
import { gepgErrorMessage } from '../../utils/gepgError';
import { formatDateTime } from '../../utils/format';

export default function BillPrintPage() {
  const { billId } = useParams<{ billId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const type = searchParams.get('type') === 'transfer' ? 'transfer' : 'bill';

  const [doc, setDoc] = useState<PrintBillDocument | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);

  useEffect(() => {
    if (!billId) return;
    setLoading(true);
    setError('');
    billsApi
      .printData(billId, type)
      .then((res) => setDoc(res.data.data))
      .catch((err) => setError(gepgErrorMessage(err, 'Could not load the document')))
      .finally(() => setLoading(false));
  }, [billId, type]);

  // the bill document is the payment instruction; what was paid is shown here, each with its receipt
  useEffect(() => {
    if (!billId) return;
    billsApi
      .get(billId)
      .then((res) => setPayments(res.data.data.payments ?? []))
      .catch(() => setPayments([]));
  }, [billId]);

  return (
    <div style={{ background: '#eee', minHeight: '100vh', padding: '12px' }}>
      <div className="no-print mx-auto mb-3 flex max-w-[190mm] flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={() => navigate(`/bills/${billId}`)} className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50">
          ← Back to bill
        </button>
        <Link
          to={`/bills/${billId}/print${type === 'bill' ? '?type=transfer' : ''}`}
          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50"
        >
          {type === 'bill' ? 'Show TISS/SWIFT transfer bill' : 'Show standard bill'}
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!doc}
          className="ml-auto rounded-lg bg-brand-500 px-4 py-1.5 font-medium text-white hover:bg-brand-600 disabled:opacity-50"
        >
          Print
        </button>
      </div>

      {payments.length > 0 && (
        <div className="no-print mx-auto mb-3 max-w-[190mm] rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          <p className="mb-1 font-medium">
            {payments.length === 1 ? '1 payment received' : `${payments.length} payments received`} for this bill
          </p>
          <ul className="space-y-1">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {p.currency} {Number(p.paid_amount).toLocaleString()} on{' '}
                  {formatDateTime(p.transaction_datetime)}
                </span>
                <span>
                  via {p.psp_name || 'unknown PSP'}
                  {p.used_payment_channel ? ` (${p.used_payment_channel})` : ''}
                </span>
                <span>receipt {p.pay_ref_id || p.transaction_id}</span>
                <Link to={`/payments/${p.id}/receipt`} className="font-medium text-brand-600 hover:underline">
                  Print receipt
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && <p className="no-print text-center text-sm text-gray-600">Loading…</p>}
      {error && <p className="no-print mx-auto max-w-[190mm] rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {doc && (
        <>
          {doc.warnings.length > 0 && (
            <div className="no-print mx-auto mb-3 max-w-[190mm]">
              {doc.warnings.map((w) => (
                <div key={w} className="gepg-doc-screen-note">
                  {w}
                </div>
              ))}
            </div>
          )}
          <BillDocument doc={doc} />
        </>
      )}
    </div>
  );
}
