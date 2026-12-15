// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 15/12/2026
// │ Bulk bills page: upload a CSV, send every bill to GePG, see each answer
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ComponentCard from '../../components/common/ComponentCard';
import Label from '../../components/form/Label';
import Button from '../../components/ui/button/Button';
import Badge from '../../components/ui/badge/Badge';
import { billsApi } from '../../api/bills';
import type { BillingSystemOption, CreateBillPayload } from '../../types/gepg';
import { showError } from '../../utils/alert';
import { gepgErrorMessage } from '../../utils/gepgError';

const MAX_BILLS = 100;

// one row per bill item; rows with the same billId make one bill with several items
const COLUMNS = [
  'billId', 'payerId', 'payerName', 'payerCellNumber', 'payerEmail', 'billDescription', 'billExpiryDate',
  'currency', 'exchRate', 'billPayOption', 'itemRef', 'itemAmount', 'gfsCode',
] as const;

const selectClass =
  'h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';

type Result = { billId: string; success: boolean; code?: string; message: string };

// a small CSV reader: quoted cells, doubled quotes, commas and line breaks inside quotes, a leading BOM
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const csvCell = (v: string | number | undefined) => {
  const s = v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function download(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function templateCsv(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  const exp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const lines = [
    COLUMNS.join(','),
    ['BULK-0001', 'P1001', 'Amina Juma', '255700000001', 'amina@example.com', 'Tender document', exp, 'TZS', '', '1', 'BULK-0001-1', '1000', '140401'],
    ['BULK-0002', 'P1002', 'John Mushi', '255700000002', '', 'Licence fees', exp, 'TZS', '', '3', 'BULK-0002-1', '2000', '140401'],
    ['BULK-0002', '', '', '', '', '', '', '', '', '', 'BULK-0002-2', '500', '140401'],
  ];
  return lines.map((l) => (Array.isArray(l) ? l.map(csvCell).join(',') : l)).join('\r\n') + '\r\n';
}

// turns the file's rows into bills; returns what is wrong with the file itself (the server checks each bill)
function buildBills(rows: string[][]): { bills: CreateBillPayload[]; problem?: string } {
  if (rows.length < 2) return { bills: [], problem: 'The file needs a header row and at least one bill row.' };
  const header = rows[0].map((h) => h.trim());
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) return { bills: [], problem: `Missing column(s): ${missing.join(', ')}. Download the template to see the layout.` };
  const at = (r: string[], name: string) => (r[header.indexOf(name)] ?? '').trim();

  const byId = new Map<string, CreateBillPayload>();
  for (let n = 1; n < rows.length; n++) {
    const r = rows[n];
    const id = at(r, 'billId');
    if (!id) return { bills: [], problem: `Row ${n + 1}: billId is empty.` };

    const rate = at(r, 'exchRate') ? Number(at(r, 'exchRate')) : 1;
    const amount = Number(at(r, 'itemAmount'));
    const item = {
      billItemRef: at(r, 'itemRef') || `${id}-${(byId.get(id)?.items.length ?? 0) + 1}`,
      billItemAmount: amount,
      billItemEquivAmount: Math.round(amount * rate * 100) / 100,
      gfsCode: at(r, 'gfsCode'),
    };

    const bill = byId.get(id);
    if (bill) {
      bill.items.push(item);
      bill.billAmount += amount;
      bill.billEquivAmount += item.billItemEquivAmount;
    } else {
      byId.set(id, {
        billId: id,
        billAmount: amount,
        billEquivAmount: item.billItemEquivAmount,
        billExpiryDate: at(r, 'billExpiryDate'),
        payerId: at(r, 'payerId'),
        payerName: at(r, 'payerName'),
        payerCellNumber: at(r, 'payerCellNumber') || undefined,
        payerEmail: at(r, 'payerEmail') || undefined,
        billDescription: at(r, 'billDescription') || undefined,
        currency: (at(r, 'currency') || 'TZS').toUpperCase(),
        exchRate: at(r, 'exchRate') ? rate : undefined,
        billPayOption: at(r, 'billPayOption') ? Number(at(r, 'billPayOption')) : 1,
        items: [item],
      });
    }
  }
  return { bills: [...byId.values()] };
}

export default function BillBulkPage() {
  const [systems, setSystems] = useState<BillingSystemOption[]>([]);
  const [systemId, setSystemId] = useState('');
  const [fileName, setFileName] = useState('');
  const [bills, setBills] = useState<CreateBillPayload[]>([]);
  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);

  useEffect(() => {
    billsApi.systems().then((res) => setSystems(res.data.data)).catch(() => setSystems([]));
  }, []);

  const chooseFile = async (file: File | undefined) => {
    setResults(null);
    setBills([]);
    setFileName('');
    if (!file) return;
    const { bills: parsed, problem } = buildBills(parseCsv(await file.text()));
    if (problem) {
      showError('Cannot read the file', problem);
      return;
    }
    if (parsed.length > MAX_BILLS) {
      showError('Too many bills', `A file may hold at most ${MAX_BILLS} bills; this one has ${parsed.length}. Split it.`);
      return;
    }
    setFileName(file.name);
    setBills(parsed);
  };

  const send = async () => {
    setSending(true);
    try {
      const res = await billsApi.bulk(bills, systemId ? Number(systemId) : undefined);
      setResults(res.data.results);
    } catch (err) {
      // a whole-file refusal (not a per-bill answer)
      showError('The bulk request failed', gepgErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const saveResults = () => {
    if (!results) return;
    const lines = [['billId', 'result', 'code', 'message'].join(',')].concat(
      results.map((r) => [r.billId, r.success ? 'SUBMITTED' : 'REJECTED', r.code ?? '', r.message].map(csvCell).join(',')),
    );
    download(`bulk-results-${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\r\n') + '\r\n');
  };

  const ok = results?.filter((r) => r.success).length ?? 0;
  const total = bills.reduce((sum, b) => sum + b.billAmount, 0);

  return (
    <div>
      <PageMeta title="Bulk Bills | Tanzania Police Force Corporation Sole" description="Create many bills from a file" />
      <PageBreadcrumb pageTitle="Bulk Bills" />

      <div className="space-y-4">
        <ComponentCard title="1. Choose the file">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Create these bills for</Label>
              <select className={selectClass} value={systemId} onChange={(e) => setSystemId(e.target.value)}>
                <option value="">No billing system (dashboard bills)</option>
                {systems.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code} - {x.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label>CSV file (up to {MAX_BILLS} bills)</Label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => chooseFile(e.target.files?.[0])}
                className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border file:border-gray-300 file:bg-white file:px-3 file:py-2 file:text-sm dark:text-gray-300 dark:file:border-gray-700 dark:file:bg-gray-900"
              />
              <p className="mt-1 text-xs text-gray-400">
                One row per bill item. Rows with the same billId are one bill with several items. Dates are YYYY-MM-DD; payment option is 1 full, 2 partial, 3 exact, 4 any amount, 5 limited.
              </p>
              <button type="button" className="mt-2 text-sm font-medium text-brand-500 hover:underline" onClick={() => download('bulk-bills-template.csv', templateCsv())}>
                Download the template
              </button>
            </div>
          </div>
        </ComponentCard>

        {bills.length > 0 && !results && (
          <ComponentCard title={`2. Check and send: ${bills.length} bill${bills.length === 1 ? '' : 's'} from ${fileName}`}>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-gray-100 dark:bg-white/[0.05]">
                    {['Bill ID', 'Payer', 'Items', 'Amount', 'Currency', 'Expires'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {bills.map((b) => (
                    <tr key={b.billId} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                      <td className="px-3 py-2 text-sm font-medium text-gray-800 dark:text-white/90">{b.billId}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{b.payerName || '—'}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{b.items.length}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{b.billAmount.toLocaleString()}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{b.currency}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{b.billExpiryDate || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Each bill is checked and sent on its own: a bad bill is rejected with its reason and the others still go through. Total {total.toLocaleString()} (mixed currencies are added as typed).
              </p>
              <Button onClick={send} disabled={sending}>{sending ? 'Sending…' : `Send ${bills.length} to GePG`}</Button>
            </div>
          </ComponentCard>
        )}

        {results && (
          <ComponentCard title={`3. Results: ${ok} of ${results.length} sent to GePG`}>
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-gray-100 dark:bg-white/[0.05]">
                    {['Bill ID', 'Result', 'GePG code', 'Message'].map((h) => (
                      <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {results.map((r) => (
                    <tr key={r.billId} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                      <td className="px-3 py-2 text-sm font-medium text-gray-800 dark:text-white/90">{r.billId}</td>
                      <td className="px-3 py-2 text-sm">
                        <Badge color={r.success ? 'success' : 'error'} size="sm">{r.success ? 'Submitted' : 'Rejected'}</Badge>
                      </td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{r.code ?? '—'}</td>
                      <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{r.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              "Submitted" means GePG accepted the request; each control number arrives a moment later and shows on the bill.
            </p>
            <div className="mt-4 flex gap-2">
              <Button variant="outline" onClick={saveResults}>Save results (CSV)</Button>
              <Link to="/bills"><Button variant="outline">Go to bills</Button></Link>
              <Button onClick={() => { setResults(null); setBills([]); setFileName(''); }}>Upload another file</Button>
            </div>
          </ComponentCard>
        )}
      </div>
    </div>
  );
}
