// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Control number in bold, with a hover card of the bill's quick details
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { billsApi } from '../../api/bills';
import type { Bill } from '../../types/gepg';
import { formatDate, formatDateTime } from '../../utils/format';

const WIDTH = 288;
const OPEN_DELAY = 250;
const CLOSE_DELAY = 150;

// one request per bill while the page is open, shared by every control number that shows it
const cache = new Map<string, Promise<Bill>>();
function loadBill(billId: string): Promise<Bill> {
  if (!cache.has(billId)) {
    const p = billsApi.get(billId).then((res) => res.data.data);
    p.catch(() => cache.delete(billId));
    cache.set(billId, p);
  }
  return cache.get(billId)!;
}

const STATUS_CLASS: Record<string, string> = {
  PAID: 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-400',
  APPROVED: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400',
  PENDING: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400',
  REJECTED: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400',
};

interface Props {
  value?: string | null;
  /** the bill this control number belongs to; without it the number is shown bold with no card */
  billId?: string | null;
  className?: string;
}

export default function ControlNumber({ value, billId, className = '' }: Props) {
  const anchor = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [pos]);

  if (!value) return <span className={className}>—</span>;

  const open = () => {
    window.clearTimeout(timer.current);
    if (!billId) return;
    timer.current = window.setTimeout(() => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8));
      // below when there is room, otherwise above
      setPos(window.innerHeight - r.bottom > 260 ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
      loadBill(billId)
        .then((b) => { setBill(b); setFailed(false); })
        .catch(() => setFailed(true));
    }, OPEN_DELAY);
  };

  const close = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPos(null), CLOSE_DELAY);
  };

  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    });
  };

  const paid = Number(bill?.totalPaid ?? 0);
  const payments = bill?.payments ?? [];
  const last = payments[payments.length - 1];

  return (
    <>
      <span
        ref={anchor}
        tabIndex={billId ? 0 : undefined}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        className={`font-semibold tabular-nums text-gray-900 dark:text-white ${billId ? 'cursor-help border-b border-dotted border-gray-400 outline-none' : ''} ${className}`}
      >
        {value}
      </span>

      {pos &&
        createPortal(
          <div
            role="tooltip"
            onMouseEnter={() => window.clearTimeout(timer.current)}
            onMouseLeave={close}
            style={{ position: 'fixed', left: pos.left, top: pos.top, bottom: pos.bottom, width: WIDTH, zIndex: 99999 }}
            className="rounded-xl border border-gray-200 bg-white p-3 text-sm shadow-lg dark:border-gray-700 dark:bg-gray-900"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-semibold tabular-nums text-gray-900 dark:text-white">{value}</span>
              <button type="button" onClick={copy} className="rounded-md border border-gray-200 px-2 py-0.5 text-xs text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800">
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            {!bill && !failed && <p className="text-xs text-gray-500">Loading…</p>}
            {failed && <p className="text-xs text-red-600">Could not load the bill</p>}

            {bill && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-gray-500 dark:text-gray-400">Bill</dt>
                <dd className="flex items-center justify-between gap-2 text-gray-800 dark:text-white/90">
                  <span className="truncate">{bill.bill_id}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_CLASS[bill.status] ?? 'bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400'}`}>
                    {bill.status}
                  </span>
                </dd>
                <dt className="text-gray-500 dark:text-gray-400">Payer</dt>
                <dd className="truncate text-gray-800 dark:text-white/90">{bill.payer_name}</dd>
                <dt className="text-gray-500 dark:text-gray-400">Amount</dt>
                <dd className="text-gray-800 dark:text-white/90">
                  {bill.currency} {Number(bill.bill_amount).toLocaleString()}
                </dd>
                <dt className="text-gray-500 dark:text-gray-400">Paid</dt>
                <dd className="text-gray-800 dark:text-white/90">
                  {bill.currency} {paid.toLocaleString()}
                  {Number(bill.remainingAmount ?? 0) > 0 && paid > 0 && (
                    <span className="text-gray-500"> · {Number(bill.remainingAmount).toLocaleString()} left</span>
                  )}
                </dd>
                {last && (
                  <>
                    <dt className="text-gray-500 dark:text-gray-400">Last paid</dt>
                    <dd className="text-gray-800 dark:text-white/90">
                      {formatDateTime(last.transaction_datetime)}
                      {last.psp_name ? ` via ${last.psp_name}` : ''}
                    </dd>
                  </>
                )}
                <dt className="text-gray-500 dark:text-gray-400">Bill date</dt>
                <dd className="text-gray-800 dark:text-white/90">{formatDate(bill.created_at)}</dd>
                <dt className="text-gray-500 dark:text-gray-400">Expires</dt>
                <dd className="text-gray-800 dark:text-white/90">{formatDateTime(bill.bill_expiry_date)}</dd>
                {bill.billing_system_code && (
                  <>
                    <dt className="text-gray-500 dark:text-gray-400">System</dt>
                    <dd className="text-gray-800 dark:text-white/90">
                      {bill.billing_system_code}
                      {bill.external_ref ? ` (${bill.external_ref})` : ''}
                    </dd>
                  </>
                )}
              </dl>
            )}

            {billId && (
              <Link to={`/bills/${billId}`} className="mt-2 inline-block text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
                Open bill →
              </Link>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
