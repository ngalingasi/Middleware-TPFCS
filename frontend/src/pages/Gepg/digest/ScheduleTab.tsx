// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: when it goes out, and whether this server can send it
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import Badge from '../../../components/ui/badge/Badge';
import Button from '../../../components/ui/button/Button';
import Label from '../../../components/form/Label';
import { toast } from '../../../components/tpfcs/Toast';
import { digestApi, type DigestOverview } from '../../../api/digest';
import { gepgErrorMessage } from '../../../utils/gepgError';
import { formatDateTime } from '../../../utils/format';

const field = 'h-9 rounded-lg border border-gray-300 bg-transparent px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';

export default function ScheduleTab({ overview, onChanged }: { overview: DigestOverview; onChanged: () => void }) {
  const s = overview.settings;
  const [enabled, setEnabled] = useState(s.enabled);
  const [sendTime, setSendTime] = useState(s.sendTime);
  const [days, setDays] = useState<string>(s.days);
  const [sendEmpty, setSendEmpty] = useState(s.sendEmpty);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setEnabled(s.enabled);
    setSendTime(s.sendTime);
    setDays(s.days);
    setSendEmpty(s.sendEmpty);
  }, [s.enabled, s.sendTime, s.days, s.sendEmpty]);

  const dirty = enabled !== s.enabled || sendTime !== s.sendTime || days !== s.days || sendEmpty !== s.sendEmpty;

  const save = async () => {
    setSaving(true);
    try {
      await digestApi.saveSettings({ enabled, sendTime, days: days as 'every' | 'weekdays', sendEmpty });
      toast.success('Schedule saved');
      onChanged();
    } catch (err) {
      toast.error('Could not save', gepgErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    if (!window.confirm(`Send today's digest now to all ${overview.recipientCount} active recipient(s)? Emails and SMS go out immediately.`)) return;
    setRunning(true);
    try {
      const res = await digestApi.runNow();
      toast.success('Digest sent', res.data.message);
      onChanged();
    } catch (err) {
      toast.error('Could not send', gepgErrorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const channel = (name: string, c: { configured: boolean; detail: string }) => (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
      <div>
        <p className="text-sm font-medium text-gray-800 dark:text-white/90">{name}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{c.detail}</p>
      </div>
      <Badge color={c.configured ? 'success' : 'warning'} size="sm">{c.configured ? 'Ready' : 'Not set up'}</Badge>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Send the daily digest automatically
        </label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>Send at</Label>
            <input type="time" className={`${field} w-full`} value={sendTime} onChange={(e) => setSendTime(e.target.value)} />
            <p className="mt-1 text-xs text-gray-400">Tanzania time. The report covers midnight up to this time.</p>
          </div>
          <div>
            <Label>On</Label>
            <select className={`${field} w-full`} value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="every">Every day</option>
              <option value="weekdays">Weekdays only</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input type="checkbox" checked={sendEmpty} onChange={(e) => setSendEmpty(e.target.checked)} />
          Send even when nothing happened (also shows the bridge is running)
        </label>
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={save} disabled={saving || !dirty || !/^\d{2}:\d{2}$/.test(sendTime)}>{saving ? 'Saving…' : 'Save schedule'}</Button>
          <Button size="sm" variant="outline" onClick={runNow} disabled={running || overview.recipientCount === 0}>
            {running ? 'Sending…' : 'Send now to everyone'}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-700">
          <p className="text-gray-500 dark:text-gray-400">Next digest</p>
          <p className="font-medium text-gray-800 dark:text-white/90">
            {s.enabled ? (overview.nextRun ? formatDateTime(overview.nextRun) : '—') : 'Switched off'}
            {s.enabled && overview.recipientCount === 0 && <span className="ml-2 text-amber-700 dark:text-amber-400">but there are no recipients</span>}
          </p>
          <p className="mt-2 text-gray-500 dark:text-gray-400">Last digest</p>
          <p className="font-medium text-gray-800 dark:text-white/90">
            {overview.lastRun
              ? `${formatDateTime(overview.lastRun.started_at)}: ${overview.lastRun.sent} sent, ${overview.lastRun.failed} failed (${overview.lastRun.trigger_kind === 'schedule' ? 'scheduled' : `by ${overview.lastRun.triggered_by ?? 'someone'}`})`
              : 'Never sent'}
          </p>
        </div>
        {channel('Email', overview.channels.email)}
        {channel('SMS', overview.channels.sms)}
      </div>
    </div>
  );
}
