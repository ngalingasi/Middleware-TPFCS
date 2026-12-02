// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Health page: the link to GePG, billing-system delivery, certificates, alerts and what needs attention
// └──────────────────────────────────────────────────────────────────────────┘

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import Chart from 'react-apexcharts';
import type { ApexOptions } from 'apexcharts';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import ComponentCard from '../../components/common/ComponentCard';
import Badge from '../../components/ui/badge/Badge';
import Button from '../../components/ui/button/Button';
import Label from '../../components/form/Label';
import { toast } from '../../components/tpfcs/Toast';
import { monitorApi, type Health } from '../../api/monitor';
import { useGepgCodes } from '../../hooks/useGepgCodes';
import { gepgErrorMessage } from '../../utils/gepgError';
import { formatDate, formatDateTime } from '../../utils/format';

const STATUS = {
  ok: { label: 'Everything is working', box: 'border-green-200 bg-green-50 text-green-800 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300', dot: 'bg-green-500' },
  warning: { label: 'Needs a look', box: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300', dot: 'bg-amber-500' },
  critical: { label: 'Needs attention now', box: 'border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300', dot: 'bg-red-500' },
} as const;

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-800">
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-1 text-xl font-semibold text-gray-800 dark:text-white/90">{value}</p>
      {sub && <p className="text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

const ms = (v: number | null) => (v === null ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);

function certLine(name: string, c: Health['certificates']['signing'], note?: string) {
  return (
    <div key={name} className="flex items-start justify-between gap-3 text-sm">
      <div>
        <p className="font-medium text-gray-800 dark:text-white/90">{name}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {!c.installed ? 'Not installed' : `${c.subject ?? 'certificate'} - valid until ${formatDate(c.validTo)}${c.daysLeft !== null && c.daysLeft !== undefined ? ` (${c.expired ? `expired ${-c.daysLeft} days ago` : `${c.daysLeft} days left`})` : ''}`}
        </p>
        {note && c.expired && <p className="text-xs text-gray-400">{note}</p>}
      </div>
      <Badge color={!c.installed ? 'warning' : c.expired ? 'warning' : 'success'} size="sm">{!c.installed ? 'Missing' : c.expired ? 'Expired' : 'Valid'}</Badge>
    </div>
  );
}

export default function HealthPage() {
  const describeCode = useGepgCodes();
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState('');
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    monitorApi
      .health(hours)
      .then((res) => { setHealth(res.data.data); setError(''); })
      .catch((err) => setError(gepgErrorMessage(err, 'Could not load the health page')));
  }, [hours]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  const act = async (name: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(name);
    try {
      await fn();
      toast.success(done);
      load();
    } catch (err) {
      toast.error('Did not work', gepgErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const saveAuto = (autoRecon: Parameters<typeof monitorApi.saveAutomation>[0]['autoRecon'], alerts?: Parameters<typeof monitorApi.saveAutomation>[0]['alerts']) =>
    act('save', () => monitorApi.saveAutomation({ autoRecon, alerts }), 'Saved');

  if (error) return <div><PageBreadcrumb pageTitle="Health" /><p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p></div>;
  if (!health) return <div><PageBreadcrumb pageTitle="Health" /><p className="text-sm text-gray-500">Loading…</p></div>;

  const st = STATUS[health.status];
  const g = health.gepg;
  const rec = health.reconciliation;
  const al = health.automation.alerts;

  const chartOptions: ApexOptions = {
    colors: ['#465fff', '#ef4444'],
    chart: { fontFamily: 'Outfit, sans-serif', type: 'bar', stacked: true, toolbar: { show: false }, animations: { enabled: false } },
    plotOptions: { bar: { columnWidth: '60%', borderRadius: 3 } },
    dataLabels: { enabled: false },
    xaxis: { categories: g.hourly.map((h) => h.hour.slice(5, 16).replace('-', '/')), labels: { rotate: -45, hideOverlappingLabels: true } },
    yaxis: { labels: { formatter: (v: number) => String(Math.round(v)) } },
    legend: { position: 'top' },
    grid: { borderColor: '#e5e7eb', strokeDashArray: 3 },
    noData: { text: 'No requests to GePG in this time' },
  };

  return (
    <div className="space-y-4">
      <PageMeta title="Health | Tanzania Police Force Corporation Sole" description="Is the bridge working" />
      <PageBreadcrumb pageTitle="Health" />

      <div className={`rounded-2xl border p-4 ${st.box}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`h-3 w-3 rounded-full ${st.dot}`} />
            <p className="text-lg font-semibold">{st.label}</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} className="h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800">
              {[[1, 'Last hour'], [6, 'Last 6 hours'], [24, 'Last 24 hours'], [72, 'Last 3 days'], [168, 'Last 7 days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <Button size="sm" variant="outline" disabled={busy === 'check'} onClick={() => act('check', () => monitorApi.checkAlerts(), 'Checked')}>Check now</Button>
          </div>
        </div>
        {health.reasons.length > 0 && <ul className="mt-2 list-disc pl-6 text-sm">{health.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        <p className="mt-1 text-xs opacity-70">Updated {formatDateTime(health.generatedAt)}. This page refreshes every minute.</p>
      </div>

      {health.alerts.length > 0 && (
        <ComponentCard title="Open alerts" desc="Problems the bridge found. They close by themselves when the cause is gone.">
          <div className="space-y-2">
            {health.alerts.map((a) => (
              <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-800">
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-white/90"><Badge color={a.severity === 'critical' ? 'error' : 'warning'} size="sm">{a.severity}</Badge> {a.title}</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{a.detail}</p>
                  <p className="mt-1 text-xs text-gray-400">Since {formatDateTime(a.opened_at)}{a.notify_count ? `, people told ${a.notify_count} time${a.notify_count === 1 ? '' : 's'}` : ''}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => act(`dismiss${a.id}`, () => monitorApi.dismissAlert(a.id), 'Dismissed')}>Dismiss</Button>
              </div>
            ))}
          </div>
        </ComponentCard>
      )}

      <ComponentCard title="Link to GePG" desc={`Requests the bridge made to GePG, last ${hours === 1 ? 'hour' : hours < 48 ? `${hours} hours` : `${hours / 24} days`}`}>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Requests" value={String(g.requests)} sub={`${g.failed} failed`} />
          <Stat label="Worked" value={g.successRate === null ? '—' : `${g.successRate}%`} />
          <Stat label="Average answer time" value={ms(g.avgMs)} />
          <Stat label="Slowest 5%" value={ms(g.p95Ms)} />
          <Stat label="Last good answer" value={g.lastSuccess ? formatDateTime(g.lastSuccess) : 'none yet'} />
        </div>
        {g.lastFailure && <p className="mb-3 text-xs text-gray-500">Last failure: {formatDateTime(g.lastFailure.at)} - {g.lastFailure.error ?? 'no detail'}</p>}
        <Chart
          options={chartOptions}
          series={[{ name: 'Worked', data: g.hourly.map((h) => h.requests - h.failed) }, { name: 'Failed', data: g.hourly.map((h) => h.failed) }]}
          type="bar"
          height={220}
        />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <Label>By kind of request</Label>
            {g.byOperation.length === 0 && <p className="text-xs text-gray-400">None</p>}
            {g.byOperation.map((o) => <p key={o.operation} className="text-sm text-gray-700 dark:text-gray-300">{o.operation}: {o.requests} ({o.succeeded} worked, {ms(o.avgMs)})</p>)}
          </div>
          <div>
            <Label>What GePG answered</Label>
            {g.replyCodes.length === 0 && <p className="text-xs text-gray-400">None</p>}
            {g.replyCodes.map((c) => <p key={c.code} className="text-sm text-gray-700 dark:text-gray-300">{c.code} x{c.count} <span className="text-xs text-gray-400">{describeCode(c.code)}</span></p>)}
          </div>
          <div>
            <Label>Messages GePG sent us</Label>
            {g.callbacks.length === 0 && <p className="text-xs text-gray-400">None</p>}
            {g.callbacks.map((c) => <p key={c.code} className="text-sm text-gray-700 dark:text-gray-300">We answered {c.code} x{c.count} <span className="text-xs text-gray-400">{describeCode(c.code)}</span></p>)}
          </div>
        </div>
      </ComponentCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ComponentCard title="Billing systems" desc="Events waiting to reach them">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Waiting" value={String(health.outbox.pending)} sub={health.outbox.oldestPendingMinutes !== null ? `oldest ${health.outbox.oldestPendingMinutes} min` : undefined} />
            <Stat label="Could not deliver" value={String(health.outbox.dead)} />
            <div className="flex items-end"><Link to="/outbox" className="text-sm text-brand-600 hover:underline dark:text-brand-400">Open the Outbox</Link></div>
          </div>
          {health.outbox.bySystem.map((s) => <p key={`${s.system}${s.status}`} className="mt-2 text-sm text-gray-700 dark:text-gray-300">{s.system}: {s.count} {s.status === 'DEAD' ? 'could not be delivered' : 'waiting'}</p>)}
        </ComponentCard>

        <ComponentCard title="Certificates" desc="The bridge signs its requests with the first one">
          <div className="space-y-3">
            {certLine('Your signing certificate', health.certificates.signing, health.environment === 'UAT' ? 'GePG\'s UAT test key is expired on purpose; production needs a current one.' : undefined)}
            {certLine('GePG\'s public certificate', health.certificates.gepgPublic, health.environment === 'UAT' ? 'GePG\'s UAT test certificate is expired on purpose.' : undefined)}
          </div>
        </ComponentCard>
      </div>

      <ComponentCard title="Automatic reconciliation" desc="Asks GePG every day for the day before, and again until it answers">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
              <input type="checkbox" checked={rec.settings.autoRecon.enabled} onChange={(e) => saveAuto({ enabled: e.target.checked })} /> Ask for yesterday's reconciliation automatically
            </label>
            <div className="grid grid-cols-3 gap-3">
              <div><Label>After</Label><input type="time" defaultValue={rec.settings.autoRecon.time} onBlur={(e) => e.target.value && e.target.value !== rec.settings.autoRecon.time && saveAuto({ time: e.target.value })} className="h-9 w-full rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-700 dark:text-white/90" /></div>
              <div><Label>Retry every (min)</Label><input type="number" min={5} max={240} defaultValue={rec.settings.autoRecon.retryMinutes} onBlur={(e) => Number(e.target.value) !== rec.settings.autoRecon.retryMinutes && saveAuto({ retryMinutes: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-700 dark:text-white/90" /></div>
              <div><Label>Most tries a day</Label><input type="number" min={1} max={24} defaultValue={rec.settings.autoRecon.maxTries} onBlur={(e) => Number(e.target.value) !== rec.settings.autoRecon.maxTries && saveAuto({ maxTries: Number(e.target.value) })} className="h-9 w-full rounded-lg border border-gray-300 bg-transparent px-2 text-sm dark:border-gray-700 dark:text-white/90" /></div>
            </div>
            <p className="text-xs text-gray-500">GePG accepts the request between 06:00 and 23:59, and 7321 means it could not do it yet, so the bridge retries.</p>
          </div>
          <div className="space-y-2 rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-800">
            <p className="text-gray-500 dark:text-gray-400">For {formatDate(rec.forDate)}</p>
            <p className="font-medium text-gray-800 dark:text-white/90">
              {rec.action === 'off' ? 'Switched off' : rec.action === 'done' ? 'Done: GePG sent its list' : rec.action === 'gave-up' ? `Gave up after ${rec.triesToday} tries today` : rec.action === 'send' ? 'About to ask GePG' : rec.reason ?? 'Waiting'}
            </p>
            {rec.lastAuto && <p className="text-xs text-gray-500">Last automatic request: {formatDateTime(rec.lastAuto.created_at)}, {rec.lastAuto.status}{rec.lastAuto.status_code ? ` (${rec.lastAuto.status_code})` : ''}{rec.lastAuto.differences ? `, ${rec.lastAuto.differences} differences` : ''}</p>}
            <Button size="sm" variant="outline" disabled={busy === 'recon'} onClick={() => act('recon', () => monitorApi.reconcileNow(), 'Asked GePG')}>Ask GePG now</Button>
          </div>
        </div>
      </ComponentCard>

      <ComponentCard title="Alerts" desc="Tell people by email (and SMS for the serious ones) when something goes wrong">
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
            <input type="checkbox" checked={al.enabled} onChange={(e) => saveAuto(undefined, { enabled: e.target.checked })} /> Send alerts
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {([['gepg', 'GePG is not answering, or refuses our signature'], ['events', 'A billing system is not receiving its events'], ['recon', 'Reconciliation fails or finds differences'], ['cert', 'The signing certificate is about to expire (live only)']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={al[key]} onChange={(e) => saveAuto(undefined, { [key]: e.target.checked })} /> {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Who gets them: tick "Also send alerts" for a person on the <Link to="/digest" className="text-brand-600 hover:underline dark:text-brand-400">Daily digest recipients</Link> tab.
            {' '}Email is {health.channels.email.configured ? 'ready' : 'not set up on this server'}; SMS is {health.channels.sms.configured ? 'ready' : 'not set up on this server'}.
          </p>
        </div>
      </ComponentCard>

      <ComponentCard title="Needs attention" desc={health.exceptionCount ? `${health.exceptionCount} item${health.exceptionCount === 1 ? '' : 's'}` : 'Nothing is waiting for a person'}>
        <div className="space-y-4">
          {health.exceptions.filter((x) => x.items.length > 0).map((group) => (
            <div key={group.kind}>
              <p className="mb-1 text-sm font-medium text-gray-800 dark:text-white/90">{group.title} <span className="text-gray-400">({group.items.length}{group.items.length === 10 ? '+' : ''})</span></p>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
                {group.items.map((it, i) => (
                  <li key={`${it.to}${i}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span><Link to={it.to} className="font-medium text-brand-600 hover:underline dark:text-brand-400">{it.label}</Link> <span className="text-xs text-gray-500">{it.detail}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {health.exceptionCount === 0 && <p className="text-sm text-gray-400">All clear.</p>}
        </div>
      </ComponentCard>
    </div>
  );
}
