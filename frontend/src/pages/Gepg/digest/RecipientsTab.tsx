// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: who receives it, by email, SMS or both, and for which billing system
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import Badge from '../../../components/ui/badge/Badge';
import Button from '../../../components/ui/button/Button';
import RowActions from '../../../components/common/RowActions';
import { Modal } from '../../../components/ui/modal';
import { useModal } from '../../../hooks/useModal';
import Label from '../../../components/form/Label';
import Input from '../../../components/form/input/InputField';
import { toast } from '../../../components/tpfcs/Toast';
import { digestApi, type DigestOverview, type DigestRecipient } from '../../../api/digest';
import { gepgUsersApi } from '../../../api/gepgUsers';
import { billsApi } from '../../../api/bills';
import { gepgErrorMessage } from '../../../utils/gepgError';
import LoadError, { toFailure, type LoadFailure } from './LoadError';
import type { BillingSystemOption, GepgUser } from '../../../types/gepg';

const selectClass =
  'h-9 w-full rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';
const TH = 'px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide dark:text-gray-300';

interface Form {
  kind: 'user' | 'contact';
  userId: string;
  name: string;
  email: string;
  mobile: string;
  sendEmail: boolean;
  sendSms: boolean;
  sendAlerts: boolean;
  billingSystemId: string;
}
const EMPTY: Form = { kind: 'user', userId: '', name: '', email: '', mobile: '', sendEmail: true, sendSms: false, sendAlerts: false, billingSystemId: '' };

export default function RecipientsTab({ overview }: { overview: DigestOverview | null }) {
  const modal = useModal();
  const [recipients, setRecipients] = useState<DigestRecipient[]>([]);
  const [users, setUsers] = useState<GepgUser[]>([]);
  const [systems, setSystems] = useState<BillingSystemOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<DigestRecipient | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);

  const load = () => {
    setLoading(true);
    digestApi
      .recipients()
      .then((res) => { setRecipients(res.data.data); setLoadError(null); })
      .catch((err) => setLoadError(toFailure(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    gepgUsersApi.list(1, 100).then((res) => setUsers(res.data.data)).catch(() => setUsers([]));
    billsApi.systems().then((res) => setSystems(res.data.data)).catch(() => setSystems([]));
  }, []);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    modal.openModal();
  };

  const openEdit = (r: DigestRecipient) => {
    setEditing(r);
    setForm({
      kind: r.kind, userId: r.userId ? String(r.userId) : '', name: r.name ?? '', email: r.email ?? '', mobile: r.mobile ?? '',
      sendEmail: r.sendEmail, sendSms: r.sendSms, sendAlerts: r.sendAlerts, billingSystemId: r.billingSystemId ? String(r.billingSystemId) : '',
    });
    modal.openModal();
  };

  const chosenUser = users.find((u) => String(u.id) === form.userId);

  const save = async () => {
    setSaving(true);
    try {
      const common = { sendEmail: form.sendEmail, sendSms: form.sendSms, sendAlerts: form.sendAlerts, billingSystemId: form.billingSystemId ? Number(form.billingSystemId) : null };
      if (editing) {
        await digestApi.updateRecipient(editing.id, form.kind === 'user' ? common : { ...common, name: form.name, email: form.email, mobile: form.mobile });
        toast.success('Recipient saved');
      } else {
        await digestApi.addRecipient(form.kind === 'user' ? { ...common, userId: Number(form.userId) } : { ...common, name: form.name, email: form.email, mobile: form.mobile });
        toast.success('Recipient added');
      }
      modal.closeModal();
      load();
    } catch (err) {
      toast.error('Could not save', gepgErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (r: DigestRecipient) => {
    try {
      await digestApi.updateRecipient(r.id, { active: !r.active });
      load();
    } catch (err) {
      toast.error('Could not change', gepgErrorMessage(err));
    }
  };

  const remove = async (r: DigestRecipient) => {
    if (!window.confirm(`Stop sending the digest to ${r.name}?`)) return;
    try {
      await digestApi.removeRecipient(r.id);
      toast.success('Recipient removed');
      load();
    } catch (err) {
      toast.error('Could not remove', gepgErrorMessage(err));
    }
  };

  const test = async (r: DigestRecipient) => {
    if (!window.confirm(`Send today's digest to ${r.name} now, on ${[r.sendEmail && 'email', r.sendSms && 'SMS'].filter(Boolean).join(' and ')}?`)) return;
    try {
      await digestApi.testRecipient(r.id);
      toast.success('Test sent', `To ${r.name}. See the History tab.`);
    } catch (err) {
      toast.error('Test failed', gepgErrorMessage(err));
    }
  };

  const canSave =
    !saving && (form.sendEmail || form.sendSms) &&
    (form.kind === 'user' ? !!form.userId : !!form.name.trim() && (!form.sendEmail || !!form.email.trim()) && (!form.sendSms || !!form.mobile.trim()));

  return (
    <div>
      {overview && (!overview.channels.email.configured || !overview.channels.sms.configured) && (
        <div className="mb-4 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {!overview.channels.email.configured && <p>Email cannot be sent from this server: {overview.channels.email.detail}.</p>}
          {!overview.channels.sms.configured && <p>SMS cannot be sent from this server: {overview.channels.sms.detail}.</p>}
        </div>
      )}

      {loadError && <div className="mb-4"><LoadError failure={loadError} onRetry={load} /></div>}

      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Everyone here gets the digest at the time set on the Schedule tab. A recipient can be limited to one billing system.
        </p>
        <Button size="sm" onClick={openAdd}>+ Add recipient</Button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="bg-gray-100 dark:bg-white/[0.05]">
              <th className={TH}>Recipient</th>
              <th className={TH}>Sent by</th>
              <th className={TH}>Report covers</th>
              <th className={TH}>Status</th>
              <th className={TH}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {loading && <tr><td colSpan={5} className="px-4 py-4 text-center text-sm text-gray-400">Loading…</td></tr>}
            {!loading && !loadError && recipients.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-400">No recipients yet. Nobody receives the digest until you add someone.</td></tr>
            )}
            {recipients.map((r) => (
              <tr key={r.id} className="odd:bg-white even:bg-gray-50 dark:odd:bg-transparent dark:even:bg-white/[0.03]">
                <td className="px-3 py-2 text-sm">
                  <span className="font-medium text-gray-800 dark:text-white/90">{r.name}</span>{' '}
                  <Badge color={r.kind === 'user' ? 'primary' : 'light'} size="sm">{r.kind === 'user' ? 'User' : 'Contact'}</Badge>
                </td>
                <td className="px-3 py-2 text-xs text-gray-600 dark:text-gray-300">
                  {r.sendEmail && <div>Email: {r.email || '—'}</div>}
                  {r.sendSms && <div>SMS: {r.mobile || '—'}</div>}
                  {r.sendAlerts && <div className="text-amber-700 dark:text-amber-400">+ alerts</div>}
                </td>
                <td className="px-3 py-2 text-sm text-gray-600 dark:text-gray-300">{r.billingSystemCode ?? 'All billing systems'}</td>
                <td className="px-3 py-2 text-sm">
                  <Badge color={r.active ? 'success' : 'light'} size="sm">{r.active ? 'Active' : 'Paused'}</Badge>
                  {r.problems.map((p) => (
                    <div key={p} className="mt-1 text-xs text-amber-700 dark:text-amber-400">{p}</div>
                  ))}
                </td>
                <td className="px-3 py-2 text-right">
                  <RowActions
                    actions={[
                      { label: 'Send test now', onClick: () => test(r) },
                      { label: 'Edit', onClick: () => openEdit(r) },
                      { label: r.active ? 'Pause' : 'Resume', onClick: () => toggleActive(r) },
                      { label: 'Remove', onClick: () => remove(r), danger: true },
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={modal.isOpen} onClose={modal.closeModal} className="relative w-full max-w-lg rounded-3xl bg-white p-6 dark:bg-gray-900">
        <h4 className="mb-4 text-lg font-semibold text-gray-800 dark:text-white/90">{editing ? 'Edit recipient' : 'Add recipient'}</h4>
        <div className="space-y-4">
          {!editing && (
            <div className="flex gap-2">
              {(['user', 'contact'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => set('kind', k)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm ${form.kind === k ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-400' : 'border-gray-300 text-gray-600 dark:border-gray-700 dark:text-gray-300'}`}
                >
                  {k === 'user' ? 'A dashboard user' : 'Someone else'}
                </button>
              ))}
            </div>
          )}

          {form.kind === 'user' ? (
            <div>
              <Label>User *</Label>
              <select className={selectClass} value={form.userId} onChange={(e) => set('userId', e.target.value)} disabled={!!editing}>
                <option value="">Choose a user…</option>
                {users.filter((u) => u.status === 'ACTIVE' || String(u.id) === form.userId).map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name} ({u.username})</option>
                ))}
              </select>
              {(chosenUser || editing) && (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Email {(chosenUser?.email ?? editing?.email) || 'none'}; mobile {(chosenUser?.mobile ?? editing?.mobile) || 'none (add it on the Users page to send SMS)'}.
                </p>
              )}
            </div>
          ) : (
            <>
              <div>
                <Label>Name *</Label>
                <Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Used to greet them: Hello {{first_name}}" />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label>Email {form.sendEmail ? '*' : ''}</Label>
                  <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
                </div>
                <div>
                  <Label>Mobile {form.sendSms ? '*' : ''}</Label>
                  <Input value={form.mobile} onChange={(e) => set('mobile', e.target.value)} placeholder="0712345678" />
                </div>
              </div>
            </>
          )}

          <div>
            <Label>Send by</Label>
            <div className="flex gap-6 text-sm text-gray-700 dark:text-gray-300">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.sendEmail} onChange={(e) => set('sendEmail', e.target.checked)} /> Email</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.sendSms} onChange={(e) => set('sendSms', e.target.checked)} /> SMS</label>
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="checkbox" checked={form.sendAlerts} onChange={(e) => set('sendAlerts', e.target.checked)} /> Also send alerts (GePG not answering, failed reconciliation...). Serious ones go by SMS too when SMS is on.
            </label>
          </div>

          <div>
            <Label>Report covers</Label>
            <select className={selectClass} value={form.billingSystemId} onChange={(e) => set('billingSystemId', e.target.value)}>
              <option value="">All billing systems (the whole bridge)</option>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>Only {s.code} - {s.name}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-400">A billing system's contact sees only that system's bills, payments and undelivered events.</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={modal.closeModal}>Close</Button>
          <Button onClick={save} disabled={!canSave}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </Modal>
    </div>
  );
}
