// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill detail page
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ComponentCard from '../../components/common/ComponentCard';
import Badge from '../../components/ui/badge/Badge';
import Button from '../../components/ui/button/Button';
import { Modal } from '../../components/ui/modal';
import { useModal } from '../../hooks/useModal';
import Label from '../../components/form/Label';
import Input from '../../components/form/input/InputField';
import { billsApi } from '../../api/bills';
import type { BillingSystemOption } from '../../types/gepg';
import type { Bill, BillStatus } from '../../types/gepg';
import GepgDatePicker from '../../components/form/GepgDatePicker';
import { toast } from '../../components/tpfcs/Toast';
import { useGepgCodes } from '../../hooks/useGepgCodes';
import { gepgErrorMessage } from '../../utils/gepgError';
import RowActions from '../../components/common/RowActions';
import { paymentStatusColor, paymentStatusMeaning } from '../../utils/paymentStatus';
import { formatDateTime } from '../../utils/format';
import ControlNumber from '../../components/gepg/ControlNumber';
import { payOptionLabel } from '../../utils/payOption';
import { showError } from '../../utils/alert';

const STATUS_COLOR: Record<BillStatus, 'success' | 'warning' | 'error' | 'primary' | 'light'> = {
  PENDING: 'warning',
  APPROVED: 'primary',
  PAID: 'success',
  REJECTED: 'error',
  CANCELLED: 'light',
  EXPIRED: 'light',
};

// the earliest day a new expiry may be: after today, and after the date the bill already has
function dayAfter(from?: string): string {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (!from) return day(tomorrow);
  const after = new Date(from);
  after.setDate(after.getDate() + 1);
  return day(after > tomorrow ? after : tomorrow);
}

export default function BillDetailPage() {
  const { billId } = useParams<{ billId: string }>();
  const navigate = useNavigate();
  const cancelModal = useModal();
  const extendModal = useModal();
  const reuseModal = useModal();
  const invoiceModal = useModal();
  const describeCode = useGepgCodes();

  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [notifying, setNotifying] = useState(false);
  const [invoiceSystem, setInvoiceSystem] = useState('');
  const [systems, setSystems] = useState<BillingSystemOption[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();

  // Extend expiry
  const [newExpiry, setNewExpiry] = useState('');
  const [extendReason, setExtendReason] = useState('');

  // Reuse control number
  const [reuseBillId, setReuseBillId] = useState('');
  const [reuseExpiry, setReuseExpiry] = useState('');
  const [reuseReason, setReuseReason] = useState('');
  const [reuseAmounts, setReuseAmounts] = useState<string[]>([]);

  const load = () => {
    if (!billId) return;
    setLoading(true);
    billsApi
      .get(billId)
      .then((res) => setBill(res.data.data))
      .catch(() => showError('Failed to load bill'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [billId]);

  const handleSubmit = async () => {
    if (!billId) return;
    setSubmitting(true);
    try {
      await billsApi.submit(billId);
      toast.success('Submitted to GePG', 'Waiting for GePG to process the bill. Status updates automatically once processed.');
      load();
    } catch (err: any) {
      showError('Submission failed', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!billId || !cancelReason.trim()) return;
    setSubmitting(true);
    try {
      await billsApi.cancel(billId, cancelReason.trim());
      toast.success('Bill cancelled');
      cancelModal.closeModal();
      load();
    } catch (err: any) {
      showError('Cancellation failed', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openExtend = () => {
    setNewExpiry('');
    setExtendReason('');
    extendModal.openModal();
  };

  const handleExtend = async () => {
    if (!billId || !newExpiry || !extendReason.trim()) return;
    setSubmitting(true);
    try {
      await billsApi.changeExpiry(billId, newExpiry, extendReason.trim());
      toast.success('Expiry change submitted to GePG');
      extendModal.closeModal();
      load();
    } catch (err: any) {
      showError('Expiry change failed', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openReuse = () => {
    setReuseBillId('');
    setReuseExpiry('');
    setReuseReason('');
    setReuseAmounts((bill?.items ?? []).map((it) => String(it.bill_item_amount)));
    reuseModal.openModal();
  };

  const reuseTotal = reuseAmounts.reduce((sum, a) => sum + (Number(a) || 0), 0);

  const handleReuse = async () => {
    if (!bill || !bill.payment_control_number) return;
    if (!reuseBillId.trim() || !reuseExpiry || !reuseReason.trim()) {
      showError('Missing fields', 'New Bill ID, expiry date and a reason are required.');
      return;
    }
    // Same rule as the create form / server: GePG rejects zero or negative amounts (7242).
    const badItem = reuseAmounts.findIndex((a) => !Number.isFinite(Number(a)) || Number(a) <= 0);
    if (badItem !== -1) {
      showError('Invalid amount', `Item ${badItem + 1}: amount must be greater than zero.`);
      return;
    }

    setSubmitting(true);
    try {
      await billsApi.reuse({
        billId: reuseBillId.trim(),
        billAmount: reuseTotal,
        billEquivAmount: reuseTotal,
        billExpiryDate: reuseExpiry,
        payerId: bill.payer_id,
        payerName: bill.payer_name,
        payerCellNumber: bill.payer_cell_num || undefined,
        payerEmail: bill.payer_email || undefined,
        billDescription: bill.bill_description || undefined,
        currency: bill.currency,
        items: (bill.items ?? []).map((it, i) => ({
          billItemRef: it.bill_item_ref ?? '',
          billItemAmount: Number(reuseAmounts[i]),
          billItemEquivAmount: Number(reuseAmounts[i]),
          gfsCode: it.gfs_code ?? '',
        })),
        paymentControlNumber: bill.payment_control_number,
        reuseReason: reuseReason.trim(),
      });
      toast.success('Control number reuse submitted to GePG');
      reuseModal.closeModal();
      navigate(`/bills/${reuseBillId.trim()}`);
    } catch (err: any) {
      showError('Reuse failed', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // These hooks must run on every render, so they sit above the "Loading" and "not found" returns below.
  const openInvoice = () => {
    if (!bill) return;
    setInvoiceNo(bill.external_ref ?? '');
    setInvoiceSystem('');
    if (!bill.billing_system_code && systems.length === 0) billsApi.systems().then((res) => setSystems(res.data.data)).catch(() => setSystems([]));
    invoiceModal.openModal();
  };

  // the bills list sends people here with ?invoice=1 to enter the number
  useEffect(() => {
    if (bill && searchParams.get('invoice') && bill.origin === 'dashboard') {
      openInvoice();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.bill_id]);

  if (loading) return <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  if (!bill) return <p className="text-sm text-error-500">Bill not found</p>;

  // a bill staff made for a billing system keeps a generated MAN-... reference until its real invoice number is entered here
  const canSetInvoice = bill.origin === 'dashboard';
  const attached = !!bill.billing_system_code;


  const handleNotifyPayer = async () => {
    setNotifying(true);
    try {
      await billsApi.notifyPayer(bill.bill_id);
      toast.success('SMS sent to the payer');
    } catch (err) {
      showError('SMS not sent', gepgErrorMessage(err));
    } finally {
      setNotifying(false);
      load();
    }
  };

  const handleSaveInvoice = async () => {
    setSubmitting(true);
    try {
      await billsApi.setInvoiceNumber(bill.bill_id, invoiceNo.trim(), attached ? undefined : Number(invoiceSystem));
      toast.success('Invoice number saved', `${attached ? bill.billing_system_code : (systems.find((x) => String(x.id) === invoiceSystem)?.code ?? 'The billing system')} is told through its events.`);
      invoiceModal.closeModal();
      load();
    } catch (err) {
      showError('Could not save the invoice number', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = bill.status === 'PENDING' && !bill.payment_control_number;
  const canCancel = bill.status === 'PENDING' || bill.status === 'APPROVED';
  // Extending needs a live control number; reuse is for ones that are finished with.
  const canExtend = bill.status === 'APPROVED' && !!bill.payment_control_number;
  const canReuse = ['PAID', 'CANCELLED', 'EXPIRED'].includes(bill.status) && !!bill.payment_control_number;

  return (
    <div>
      <PageMeta title={`Bill ${bill.bill_id} | Tanzania Police Force Corporation Sole`} description="Bill detail" />
      <PageBreadcrumb pageTitle={`Bill ${bill.bill_id}`} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge color={STATUS_COLOR[bill.status]}>{bill.status}</Badge>
        <Badge color={bill.origin === 'dashboard' ? 'warning' : 'light'} size="sm">
          {bill.origin === 'dashboard' ? 'Created on dashboard' : 'From billing system'}
        </Badge>
        {bill.billing_system_code && (
          <span className="text-sm text-gray-500 dark:text-gray-400">
            System <span className="font-medium text-gray-800 dark:text-white/90">{bill.billing_system_code}</span>
            {bill.external_ref ? ` (their ref ${bill.external_ref})` : ''}
          </span>
        )}
        {bill.origin === 'dashboard' && bill.generated_by && (
          <span className="text-sm text-gray-500 dark:text-gray-400">
            by <span className="font-medium text-gray-800 dark:text-white/90">{bill.generated_by}</span>
          </span>
        )}
        {bill.payment_control_number && (
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Control No. <ControlNumber value={bill.payment_control_number} billId={bill.bill_id} />
          </span>
        )}
        <div className="ml-auto flex gap-2">
          {canSubmit && (
            <Button size="sm" onClick={handleSubmit} disabled={submitting}>
              Submit to GePG
            </Button>
          )}
          {bill.payment_control_number && (
            <>
              <Button size="sm" variant="outline" onClick={() => navigate(`/bills/${bill.bill_id}/print`)} disabled={submitting}>
                Print Bill
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/bills/${bill.bill_id}/print?type=transfer`)} disabled={submitting}>
                Transfer Bill
              </Button>
            </>
          )}
          {canSetInvoice && (
            <Button size="sm" variant="outline" onClick={openInvoice} disabled={submitting}>
              {!attached ? 'Attach to billing system' : /^MAN-/.test(bill.external_ref ?? '') ? 'Set invoice number' : 'Change invoice number'}
            </Button>
          )}
          {canExtend && (
            <Button size="sm" variant="outline" onClick={openExtend} disabled={submitting}>
              Extend Expiry
            </Button>
          )}
          {canReuse && (
            <Button size="sm" variant="outline" onClick={openReuse} disabled={submitting}>
              Reuse Control Number
            </Button>
          )}
          {canCancel && (
            <Button size="sm" variant="outline" onClick={cancelModal.openModal} disabled={submitting}>
              Cancel Bill
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <ComponentCard title="Bill Items">
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead>
                  <tr className="bg-gray-100 dark:bg-white/[0.05]">
                    <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Item Ref</th>
                    <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">GFS Code</th>
                    <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Amount</th>
                    <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Misc Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {(bill.items ?? []).map((item, idx) => (
                    <tr key={idx} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                      <td className="px-2 py-1.5 text-sm text-gray-700 dark:text-gray-300">{item.bill_item_ref}</td>
                      <td className="px-2 py-1.5 text-sm text-gray-700 dark:text-gray-300">{item.gfs_code}</td>
                      <td className="px-2 py-1.5 text-sm font-medium text-gray-800 dark:text-white/90">
                        {Number(item.bill_item_amount).toLocaleString()}
                      </td>
                      <td className="px-2 py-1.5 text-sm text-gray-500 dark:text-gray-400">
                        {Number(item.bill_item_misc_amount ?? 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ComponentCard>

          {(bill.payments ?? []).length > 0 && (
            <ComponentCard title="Payments" desc="As reported by GePG in the payment notification">
              <div className="overflow-x-auto">
                <table className="min-w-full">
                  <thead>
                    <tr className="bg-gray-100 dark:bg-white/[0.05]">
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Receipt No</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Paid On</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Amount</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Paid Via</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">PSP Ref</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300">Status</th>
                      <th className="px-2 py-1.5 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {(bill.payments ?? []).map((p) => (
                      <tr key={p.id} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                        <td className="px-2 py-1.5 text-sm">
                          <Link to={`/payments/${p.id}`} className="text-brand-600 hover:underline dark:text-brand-400">
                            {p.pay_ref_id || p.transaction_id}
                          </Link>
                          {p.payer_name && <div className="text-xs text-gray-500 dark:text-gray-400">{p.payer_name}</div>}
                        </td>
                        <td className="px-2 py-1.5 text-sm text-gray-700 dark:text-gray-300">
                          {formatDateTime(p.transaction_datetime)}
                        </td>
                        <td className="px-2 py-1.5 text-sm font-medium text-gray-800 dark:text-white/90">
                          {p.currency} {Number(p.paid_amount).toLocaleString()}
                        </td>
                        <td className="px-2 py-1.5 text-sm text-gray-700 dark:text-gray-300">
                          {p.psp_name || '—'}
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            {[p.used_payment_channel, p.payment_type].filter(Boolean).join(' · ')}
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-sm text-gray-500 dark:text-gray-400">{p.psp_receipt_number || '—'}</td>
                        <td className="px-2 py-1.5" title={paymentStatusMeaning(p.status)}>
                          <Badge color={paymentStatusColor(p.status)} size="sm">
                            {p.status}
                          </Badge>
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <RowActions
                            actions={[
                              { label: 'View payment', onClick: () => navigate(`/payments/${p.id}`) },
                              { label: 'Print receipt', onClick: () => navigate(`/payments/${p.id}/receipt`) },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ComponentCard>
          )}

          {(bill.transaction_status || bill.transaction_status_code) && (
            <ComponentCard title="GePG Transaction Status" desc="Latest status code returned by GePG">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500 dark:text-gray-400">Transaction Status</p>
                  <p className="font-medium text-gray-800 dark:text-white/90">{bill.transaction_status ?? '—'}</p>
                </div>
                <div>
                  <p className="text-gray-500 dark:text-gray-400">Status Code</p>
                  <p className="font-medium text-gray-800 dark:text-white/90">{bill.transaction_status_code ?? '—'}</p>
                  {(bill.transaction_status_desc || describeCode(bill.transaction_status_code)) && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {bill.transaction_status_desc || describeCode(bill.transaction_status_code)}
                    </p>
                  )}
                </div>
              </div>
            </ComponentCard>
          )}
        </div>

        <div className="space-y-4">
          <ComponentCard title="Payer">
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-gray-500 dark:text-gray-400">Name</p>
                <p className="font-medium text-gray-800 dark:text-white/90">{bill.payer_name}</p>
              </div>
              <div>
                <p className="text-gray-500 dark:text-gray-400">Payer ID</p>
                <p className="font-medium text-gray-800 dark:text-white/90">{bill.payer_id}</p>
              </div>
              {bill.payer_cell_num && (
                <div>
                  <p className="text-gray-500 dark:text-gray-400">Phone</p>
                  <p className="font-medium text-gray-800 dark:text-white/90">{bill.payer_cell_num}</p>
                </div>
              )}
              {bill.payer_email && (
                <div>
                  <p className="text-gray-500 dark:text-gray-400">Email</p>
                  <p className="font-medium text-gray-800 dark:text-white/90">{bill.payer_email}</p>
                </div>
              )}
            </div>
          </ComponentCard>

          <ComponentCard title="Messages to the payer">
            <div className="space-y-3 text-sm">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {bill.payerSmsEnabled
                  ? 'The control number is texted to the payer when GePG approves the bill, if the bill has a phone number.'
                  : 'Texting payers is switched off (Settings, Messages to payers).'}
              </p>
              {(bill.payerMessages ?? []).length === 0 && <p className="text-gray-400">Nothing sent for this bill.</p>}
              {(bill.payerMessages ?? []).map((m) => (
                <div key={m.id} className="rounded-lg border border-gray-100 p-2 dark:border-gray-800">
                  <div className="flex items-center justify-between gap-2">
                    <Badge color={m.status === 'SENT' ? 'success' : m.status === 'FAILED' ? 'error' : 'light'} size="sm">{m.status}</Badge>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {formatDateTime(m.created_at)} {m.phone_masked ? `· ${m.phone_masked}` : ''} {m.trigger_kind === 'manual' ? `· by ${m.created_by ?? 'staff'}` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-700 dark:text-gray-300">{m.error ?? m.message}</p>
                </div>
              ))}
              {bill.payment_control_number && bill.payerSmsEnabled && bill.payer_cell_num && (
                <Button size="sm" variant="outline" onClick={handleNotifyPayer} disabled={notifying}>
                  {notifying ? 'Sending…' : 'Send the control number again'}
                </Button>
              )}
            </div>
          </ComponentCard>

          <ComponentCard title="Amounts">
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Bill Amount</span>
                <span className="font-medium text-gray-800 dark:text-white/90">
                  {bill.currency} {Number(bill.bill_amount).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Misc Amount</span>
                <span className="font-medium text-gray-800 dark:text-white/90">
                  {Number(bill.misc_amount ?? 0).toLocaleString()}
                </span>
              </div>
              {(bill.totalPaid ?? 0) > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Paid</span>
                    <span className="font-medium text-gray-800 dark:text-white/90">
                      {bill.currency} {Number(bill.totalPaid).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">Remaining</span>
                    <span className="font-medium text-gray-800 dark:text-white/90">
                      {bill.currency} {Number(bill.remainingAmount ?? 0).toLocaleString()}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-gray-100 pt-3 dark:border-gray-800">
                <span className="text-gray-500 dark:text-gray-400">Payment Option</span>
                <span className="font-medium text-gray-800 dark:text-white/90">
                  {payOptionLabel(bill.bill_pay_option)}
                  {bill.min_pay_amt ? ` (min ${Number(bill.min_pay_amt).toLocaleString()})` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Bill Date</span>
                <span className="font-medium text-gray-800 dark:text-white/90">{formatDateTime(bill.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Expiry Date</span>
                <span className="font-medium text-gray-800 dark:text-white/90">
                  {formatDateTime(bill.bill_expiry_date)}
                </span>
              </div>
            </div>
          </ComponentCard>
        </div>
      </div>

      <Modal
        isOpen={extendModal.isOpen}
        onClose={extendModal.closeModal}
        className="relative w-full max-w-md rounded-3xl bg-white p-6 dark:bg-gray-900"
      >
        <h4 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">Extend Expiry</h4>
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
          Current expiry: {formatDateTime(bill.bill_expiry_date)}. The control number stays the same.
        </p>
        <div className="space-y-4">
          <div>
            <Label>New expiry date *</Label>
            <GepgDatePicker value={newExpiry} onChange={setNewExpiry} placeholder="Select new expiry date" minDate={dayAfter(bill.bill_expiry_date)} />
          </div>
          <div>
            <Label>Reason *</Label>
            <Input value={extendReason} onChange={(e) => setExtendReason(e.target.value)} placeholder="e.g. Customer requested more time" />
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={extendModal.closeModal}>
            Close
          </Button>
          <Button onClick={handleExtend} disabled={submitting || !newExpiry || !extendReason.trim()}>
            Submit Change
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={invoiceModal.isOpen}
        onClose={invoiceModal.closeModal}
        className="relative w-full max-w-lg rounded-3xl bg-white p-6 dark:bg-gray-900"
      >
        <h4 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">
          {attached ? `${bill.billing_system_code} invoice number` : 'Attach to a billing system'}
        </h4>
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
          {attached
            ? `You created this bill for ${bill.billing_system_code}. Enter the invoice number ${bill.billing_system_code} uses for it. It is told about the change, and when it sends that invoice it gets this bill back, with its control number, instead of an error.`
            : 'This bill was made on the dashboard for nobody in particular. Choose the billing system it belongs to and enter that system\'s invoice number. The system is sent the bill, and every payment already made, as events.'}{' '}
          GePG's own bill id ({bill.bill_id}) does not change.
        </p>
        {!attached && (
          <div className="mb-4">
            <Label>Billing system *</Label>
            <select
              value={invoiceSystem}
              onChange={(e) => setInvoiceSystem(e.target.value)}
              className="h-9 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
            >
              <option value="">Choose…</option>
              {systems.map((x) => (
                <option key={x.id} value={x.id}>{x.code} - {x.name}</option>
              ))}
            </select>
          </div>
        )}
        <Label>Invoice number *</Label>
        <Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="As it appears in the billing system" />
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={invoiceModal.closeModal}>
            Close
          </Button>
          <Button onClick={handleSaveInvoice} disabled={submitting || !invoiceNo.trim() || (attached ? invoiceNo.trim() === bill.external_ref : !invoiceSystem)}>
            Save
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={reuseModal.isOpen}
        onClose={reuseModal.closeModal}
        className="relative w-full max-w-lg rounded-3xl bg-white p-6 dark:bg-gray-900"
      >
        <h4 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">Reuse Control Number</h4>
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
          Issues a new bill under control number {bill.payment_control_number}. Payer details and items are copied from this bill.
        </p>
        <div className="space-y-4">
          <div>
            <Label>New Bill ID *</Label>
            <Input value={reuseBillId} onChange={(e) => setReuseBillId(e.target.value)} placeholder="Must be different from this bill" />
          </div>
          <div>
            <Label>Expiry date *</Label>
            <GepgDatePicker value={reuseExpiry} onChange={setReuseExpiry} placeholder="Select expiry date" minDate={dayAfter()} />
          </div>
          {(bill.items ?? []).map((it, i) => (
            <div key={i}>
              <Label>
                Item {i + 1} amount — {it.bill_item_ref} ({it.gfs_code})
              </Label>
              <Input
                type="number"
                min="0.01"
                step={0.01}
                value={reuseAmounts[i] ?? ''}
                onChange={(e) => setReuseAmounts((prev) => prev.map((a, j) => (j === i ? e.target.value : a)))}
              />
            </div>
          ))}
          <div>
            <Label>Reason for reuse *</Label>
            <Input value={reuseReason} onChange={(e) => setReuseReason(e.target.value)} placeholder="e.g. Billed amount adjustment" />
          </div>
          <p className="text-right text-sm text-gray-500 dark:text-gray-400">
            Total: <span className="font-semibold text-gray-800 dark:text-white/90">{bill.currency} {reuseTotal.toLocaleString()}</span>
          </p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={reuseModal.closeModal}>
            Close
          </Button>
          <Button onClick={handleReuse} disabled={submitting}>
            Submit Reuse
          </Button>
        </div>
      </Modal>

      <Modal
        isOpen={cancelModal.isOpen}
        onClose={cancelModal.closeModal}
        className="relative w-full max-w-md rounded-3xl bg-white p-6 dark:bg-gray-900"
      >
        <h4 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white/90">Cancel Bill</h4>
        <Label>Cancellation reason</Label>
        <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Duplicate bill" />
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={cancelModal.closeModal}>
            Close
          </Button>
          <Button onClick={handleCancel} disabled={submitting || !cancelReason.trim()}>
            Confirm Cancellation
          </Button>
        </div>
      </Modal>
    </div>
  );
}
