// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill create page
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ComponentCard from '../../components/common/ComponentCard';
import Label from '../../components/form/Label';
import Input from '../../components/form/input/InputField';
import Select from '../../components/form/Select';
import GepgDatePicker from '../../components/form/GepgDatePicker';
import Button from '../../components/ui/button/Button';
import { billsApi } from '../../api/bills';
import { gfsCodesApi } from '../../api/gfsCodes';
import type { CreateBillPayload, GfsCodeRecord } from '../../types/gepg';
import { toast } from '../../components/tpfcs/Toast';
import { gepgErrorMessage } from '../../utils/gepgError';
import { PAY_OPTIONS, USES_MIN_PAY } from '../../utils/payOption';
import type { BillingSystemOption } from '../../types/gepg';
import { showError } from '../../utils/alert';

interface ItemRow {
  uid: number; // stable identity for React's key - array index isn't
  billItemRef: string;
  refEdited: boolean; // once the user types a reference it no longer follows the Bill ID
  billItemAmount: string;
  gfsCode: string;
}

// GePG's CustIdTyp: what kind of number the Payer ID is
const ID_TYPES = [
  { value: '5', label: 'Other ID' },
  { value: '1', label: 'NIN (National ID)' },
  { value: '2', label: 'Zanzibar ID' },
  { value: '3', label: 'Driving licence' },
  { value: '4', label: 'TIN' },
];

const ID_HINT: Record<string, string> = {
  '5': 'Any other number you know the payer by, e.g. a customer or file number',
  '1': 'The NIN exactly as on the card',
  '2': 'The Zanzibar ID number exactly as on the card',
  '3': 'The licence number exactly as on the card',
  '4': 'The TIN; it is also sent to GePG as the payer\'s TIN',
};

// BILL-251127-K4F9Q: date plus 5 random letters/digits; the user can change it
function newBillId() {
  const d = new Date();
  const date = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const random = Array.from(crypto.getRandomValues(new Uint32Array(5)), (n) => chars[n % chars.length]).join('');
  return `BILL-${date}-${random}`;
}

// MAN-20261201-0042: the reference of a bill made on the dashboard for a billing system, until its real invoice number is known
function newManualRef() {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `MAN-${date}-${String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0')}`;
}

// what the bridge generates when Customer account is left empty (backend utils/customerAccount.js);
// a very long payer ID becomes a short code there, so the preview only says "generated"
const generatedAccount = (payerId: string, prefix = 'TPF') => {
  const payer = payerId.toUpperCase().replace(/[^A-Z0-9]+/g, '');
  const account = `${prefix}-${payer}`;
  return payer && account.length <= 30 ? account : '';
};

const itemRef = (billId: string, index: number) => `${billId.trim() || 'ITEM'}-${String(index + 1).padStart(2, '0')}`;

// the first day an expiry date may be: tomorrow (GePG wants a date in the future)
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const selectClass =
  'h-9 w-full appearance-none rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm text-gray-800 shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';

export default function BillCreatePage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const [billId, setBillId] = useState(newBillId);
  // the billing system the bill is for ('' = a plain dashboard bill)
  const [systems, setSystems] = useState<BillingSystemOption[]>([]);
  const [systemId, setSystemId] = useState('');
  const system = systems.find((x) => String(x.id) === systemId);
  const freshId = (forSystem: boolean) => (forSystem ? newManualRef() : newBillId());
  const [custIdTyp, setCustIdTyp] = useState('5');
  const [payerId, setPayerId] = useState('');
  const [custAccnt, setCustAccnt] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerCellNumber, setPayerCellNumber] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [billDescription, setBillDescription] = useState('');
  const [billExpiryDate, setBillExpiryDate] = useState('');
  const [currency, setCurrency] = useState('TZS');
  const [exchRate, setExchRate] = useState('');
  const [billPayOption, setBillPayOption] = useState('1');
  const [minPayAmt, setMinPayAmt] = useState('');

  const nextUid = useRef(1);
  const emptyItem = (index: number, forBill: string): ItemRow => ({
    uid: nextUid.current++,
    billItemRef: itemRef(forBill, index),
    refEdited: false,
    billItemAmount: '',
    gfsCode: '',
  });
  const [items, setItems] = useState<ItemRow[]>(() => [emptyItem(0, billId)]);

  // references nobody has typed over follow the Bill ID and the item's position
  useEffect(() => {
    setItems((prev) => prev.map((it, i) => (it.refEdited ? it : { ...it, billItemRef: itemRef(billId, i) })));
  }, [billId]);
  const [submitImmediately, setSubmitImmediately] = useState(true);

  const [gfsCodes, setGfsCodes] = useState<GfsCodeRecord[]>([]);
  const [loadingGfsCodes, setLoadingGfsCodes] = useState(true);

  useEffect(() => {
    billsApi
      .systems()
      .then((res) => setSystems(res.data.data))
      .catch(() => setSystems([]));
  }, []);

  // a billing system's bill may only use the codes linked to that system
  useEffect(() => {
    setLoadingGfsCodes(true);
    gfsCodesApi
      .listActive(systemId ? Number(systemId) : undefined)
      .then((res) => {
        setGfsCodes(res.data.data);
        const allowed = new Set(res.data.data.map((g) => g.code));
        setItems((prev) => prev.map((it) => (it.gfsCode && !allowed.has(it.gfsCode) ? { ...it, gfsCode: '' } : it)));
      })
      .catch(() => showError('Failed to load GFS codes', 'Bill items cannot be created until this list loads - try refreshing.'))
      .finally(() => setLoadingGfsCodes(false));
  }, [systemId]);

  const chooseSystem = (value: string) => {
    setSystemId(value);
    // a generated Bill ID follows the choice (BILL-... for the dashboard, MAN-... for a billing system); a typed one stays
    if (/^(BILL|MAN)-/.test(billId)) setBillId(freshId(!!value));
  };

  const gfsCodeOptions = gfsCodes.map((g) => ({
    value: g.code,
    label: g.description ? `${g.code} — ${g.description}` : g.code,
  }));

  const totalAmount = items.reduce((sum, it) => sum + (parseFloat(it.billItemAmount) || 0), 0);

  const updateItem = (uid: number, field: 'billItemRef' | 'billItemAmount' | 'gfsCode', value: string) => {
    setItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, [field]: value, ...(field === 'billItemRef' ? { refEdited: true } : {}) } : it)));
  };

  const addItem = () => {
    if (billPayOption === '2' || billPayOption === '5') {
      setBillPayOption('1');
      toast.info('Payment option changed to Full', 'A bill with more than one item cannot be partial or limited.');
    }
    setItems((prev) => [...prev, emptyItem(prev.length, billId)]);
  };
  const removeItem = (uid: number) =>
    setItems((prev) => prev.filter((it) => it.uid !== uid).map((it, i) => (it.refEdited ? it : { ...it, billItemRef: itemRef(billId, i) })));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!billId || !payerId || !payerName || !billExpiryDate || items.some((it) => !it.billItemRef || !it.billItemAmount || !it.gfsCode)) {
      showError('Missing fields', 'Please fill in all required fields including at least one complete bill item.');
      return;
    }

    if (billExpiryDate < tomorrow()) {
      showError('Invalid expiry date', 'The expiry date must be in the future: choose tomorrow or later.');
      return;
    }

    // a currency is a three-letter code; GePG answers with its own error for one it does not support
    const ccy = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(ccy)) {
      showError('Invalid currency', 'Use a three-letter currency code such as TZS, USD or EUR.');
      return;
    }
    const rate = ccy === 'TZS' ? 1 : Number(exchRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      showError('Invalid exchange rate', `Enter how many TZS one ${ccy} is worth (greater than zero).`);
      return;
    }
    const tzs = (n: number) => Math.round(n * rate * 100) / 100;

    // a bill with several items cannot be partial or limited (GePG SIT BP001_15)
    if (items.length > 1 && (billPayOption === '2' || billPayOption === '5')) {
      showError('Invalid payment option', 'A bill with more than one item cannot be partial or limited. Choose full, exact or any amount, or keep one item.');
      return;
    }

    // GePG rejects zero/negative amounts as invalid request data (7242, SIT BP001_10)
    const badItem = items.findIndex((it) => {
      const amount = Number(it.billItemAmount);
      return !Number.isFinite(amount) || amount <= 0;
    });
    if (badItem !== -1) {
      showError('Invalid amount', `Item ${badItem + 1}: amount must be greater than zero.`);
      return;
    }

    const minPay = USES_MIN_PAY.has(billPayOption) && minPayAmt.trim() ? Number(minPayAmt) : undefined;
    if (minPay !== undefined && (!Number.isFinite(minPay) || minPay <= 0 || minPay > totalAmount)) {
      showError('Invalid minimum payment', 'It must be above zero and not more than the bill total.');
      return;
    }

    const payload: CreateBillPayload = {
      billId,
      billingSystemId: systemId ? Number(systemId) : undefined,
      billAmount: totalAmount,
      billEquivAmount: items.reduce((sum, it) => sum + tzs(parseFloat(it.billItemAmount)), 0),
      exchRate: rate,
      billExpiryDate,
      payerId,
      payerName,
      custIdTyp,
      custAccnt: custAccnt.trim() || undefined,
      payerCellNumber: payerCellNumber || undefined,
      payerEmail: payerEmail || undefined,
      billDescription: billDescription || undefined,
      currency: ccy,
      billPayOption: Number(billPayOption),
      minPayAmt: minPay,
      items: items.map((it) => ({
        billItemRef: it.billItemRef,
        billItemAmount: parseFloat(it.billItemAmount),
        billItemEquivAmount: tzs(parseFloat(it.billItemAmount)),
        gfsCode: it.gfsCode,
      })),
    };

    setSubmitting(true);
    try {
      // the bill's page is found by the id GePG knows it by (CSMIS-<reference> when it is for a billing system)
      let created: { bill?: { gepgBillId?: string } };
      if (submitImmediately) {
        created = (await billsApi.createAndSubmit(payload)).data as typeof created;
        toast.success('Bill created and submitted to GePG');
      } else {
        created = (await billsApi.create(payload)).data as typeof created;
        toast.success('Bill created', 'Submit it to GePG when ready.');
      }
      navigate(`/bills/${created.bill?.gepgBillId ?? (system ? `${system.code}-${billId}` : billId)}`);
    } catch (err: any) {
      showError('Failed to create bill', gepgErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageMeta title="New Bill | Tanzania Police Force Corporation Sole" description="Create a new bill" />
      <PageBreadcrumb pageTitle="New Bill" />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <ComponentCard title="Bill Details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Create this bill for</Label>
              <select className={selectClass} value={systemId} onChange={(e) => chooseSystem(e.target.value)}>
                <option value="">No billing system (a dashboard bill)</option>
                {systems.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.code} - {x.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-400">
                {system
                  ? `Use this when ${system.code} cannot send the bill itself. The bill belongs to ${system.code}: only its GFS codes can be used, and ${system.code} is sent the control number and every payment, like a bill it sent itself.`
                  : 'Pick a billing system only when it is unreachable and you need the control number now.'}
              </p>
            </div>
            <div>
              <Label>{system ? 'Invoice reference *' : 'Bill ID *'}</Label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Input value={billId} onChange={(e) => setBillId(e.target.value)} placeholder={system ? 'MAN-20261201-0001' : 'e.g. BILL-0001'} />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setBillId(freshId(!!system))}>
                  New ID
                </Button>
              </div>
              <p className="mt-1 text-xs text-gray-400">
                {system
                  ? `Generated. If you already know ${system.code}'s invoice number, type it here; if not, open the bill later and enter the real invoice number (GePG sees ${system.code}-${billId || '…'}).`
                  : 'Generated for you; change it to your own number if you have one.'}
              </p>
            </div>
            <div>
              <Label>Expiry Date *</Label>
              <GepgDatePicker value={billExpiryDate} onChange={setBillExpiryDate} placeholder="Select expiry date" minDate={tomorrow()} />
            </div>
            <div>
              <Label>Currency</Label>
              <Input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 3))} placeholder="TZS" />
            </div>
            {currency.trim().toUpperCase() !== 'TZS' && (
              <div>
                <Label>Exchange rate (TZS per 1 {currency.trim().toUpperCase() || 'unit'}) *</Label>
                <Input type="number" step={0.01} value={exchRate} onChange={(e) => setExchRate(e.target.value)} placeholder="e.g. 2500" />
              </div>
            )}
            <div>
              <Label>Description</Label>
              <Input value={billDescription} onChange={(e) => setBillDescription(e.target.value)} placeholder="Optional" />
            </div>
            <div className="sm:col-span-2">
              <Label>Payment option</Label>
              {/* all the choices stay visible (a dropdown closes when a screenshot is taken) */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5" role="radiogroup" aria-label="Payment option">
                {PAY_OPTIONS.map((o) => {
                  const oneItemOnly = o.value === '2' || o.value === '5';
                  const blocked = items.length > 1 && oneItemOnly;
                  const checked = billPayOption === o.value;
                  return (
                    <label
                      key={o.value}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                        blocked
                          ? 'cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-600'
                          : checked
                            ? 'border-brand-500 bg-brand-50 text-gray-800 dark:bg-brand-500/10 dark:text-white/90'
                            : 'border-gray-300 text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <input type="radio" name="billPayOption" className="mt-0.5" value={o.value} checked={checked} disabled={blocked} onChange={() => setBillPayOption(o.value)} />
                      <span>
                        <span className={`block font-medium ${blocked ? 'line-through' : ''}`}>{o.label}</span>
                        <span className="block text-xs">{blocked ? 'Not allowed: this bill has more than one item' : o.hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {items.length > 1 && (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  This bill has {items.length} items, so <strong>Partial</strong> and <strong>Limited</strong> are not available (a GePG rule). Remove an item to use them.
                </p>
              )}
            </div>
            {USES_MIN_PAY.has(billPayOption) && (
              <div>
                <Label>Minimum payment</Label>
                <Input type="number" min="0.01" step={0.01} value={minPayAmt} onChange={(e) => setMinPayAmt(e.target.value)} placeholder="Optional" />
                <p className="mt-1 text-xs text-gray-400">The smallest instalment GePG will accept. Leave empty for no minimum.</p>
              </div>
            )}
          </div>
        </ComponentCard>

        <ComponentCard title="Payer">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label>Payer ID type *</Label>
              <select className={selectClass} value={custIdTyp} onChange={(e) => setCustIdTyp(e.target.value)}>
                {ID_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Payer ID *</Label>
              <Input value={payerId} onChange={(e) => setPayerId(e.target.value)} />
              <p className="mt-1 text-xs text-gray-400">{ID_HINT[custIdTyp]}</p>
            </div>
            <div>
              <Label>Customer account</Label>
              <Input
                value={custAccnt}
                onChange={(e) => setCustAccnt(e.target.value.slice(0, 50))}
                placeholder={generatedAccount(payerId, system?.code) || 'Generated from the Payer ID'}
              />
              <p className="mt-1 text-xs text-gray-400">
                The payer's account or service number with you (customer, file or registration number). Leave it empty and the bridge uses{' '}
                {generatedAccount(payerId, system?.code) ? <span className="font-mono">{generatedAccount(payerId, system?.code)}</span> : 'one made from the Payer ID'}.
              </p>
            </div>
            <div>
              <Label>Payer Name *</Label>
              <Input value={payerName} onChange={(e) => setPayerName(e.target.value)} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={payerCellNumber} onChange={(e) => setPayerCellNumber(e.target.value)} placeholder="255700000000" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} />
            </div>
          </div>
        </ComponentCard>

        <ComponentCard title="Bill Items" desc="Each item needs a GFS (Government Finance Statistics) code">
          <div className="space-y-4">
            {!loadingGfsCodes && gfsCodes.length === 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400">
                No GFS codes configured yet — ask an admin to add one under GFS Codes before creating a bill.
              </p>
            )}
            {items.map((item) => (
              <div key={item.uid} className="grid grid-cols-1 items-start gap-3 rounded-lg border border-gray-100 p-3 sm:grid-cols-[1fr_1fr_1fr_auto] dark:border-gray-800">
                <div>
                  <Label>Item Ref *</Label>
                  <Input value={item.billItemRef} onChange={(e) => updateItem(item.uid, 'billItemRef', e.target.value)} />
                  {!item.refEdited && <p className="mt-1 text-xs text-gray-400">Generated; you can change it</p>}
                </div>
                <div>
                  <Label>GFS Code *</Label>
                  <Select
                    className="!h-9 !px-3 !py-2"
                    options={gfsCodeOptions}
                    defaultValue={item.gfsCode}
                    placeholder={loadingGfsCodes ? 'Loading…' : 'Select GFS code'}
                    onChange={(value) => updateItem(item.uid, 'gfsCode', value)}
                  />
                </div>
                <div>
                  <Label>Amount *</Label>
                  <Input type="number" min="0.01" step={0.01} value={item.billItemAmount} onChange={(e) => updateItem(item.uid, 'billItemAmount', e.target.value)} />
                </div>
                <div>
                  {/* an empty label of the same height keeps the button level with the inputs, whatever hints show below them */}
                  <Label className="invisible hidden sm:block">
                    Remove
                  </Label>
                  <Button type="button" variant="outline" size="sm" className="h-9 w-full sm:w-auto" onClick={() => removeItem(item.uid)} disabled={items.length === 1}>
                    Remove
                  </Button>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={addItem}>
              + Add Item
            </Button>

            <div className="flex justify-end border-t border-gray-100 pt-4 text-sm dark:border-gray-800">
              <span className="text-gray-500 dark:text-gray-400">
                Total: <span className="font-semibold text-gray-800 dark:text-white/90">{currency} {totalAmount.toLocaleString()}</span>
              </span>
            </div>
          </div>
        </ComponentCard>

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <input
              type="checkbox"
              checked={submitImmediately}
              onChange={(e) => setSubmitImmediately(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            Submit to GePG immediately after creating
          </label>

          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={() => navigate('/bills')}>
              Cancel
            </Button>
            <Button disabled={submitting}>{submitting ? 'Saving…' : 'Create Bill'}</Button>
          </div>
        </div>
      </form>
    </div>
  );
}
