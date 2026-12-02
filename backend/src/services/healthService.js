// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Health: how the link to GePG and to the billing systems is doing, and what needs attention
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const settings = require('./settingsService');
const certificates = require('./certificateService');
const automation = require('./automationService');
const alerts = require('./alertService');
const digest = require('./digestService');

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const sqlTime = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const dayOf = (v) => (v instanceof Date ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` : String(v).slice(0, 10));

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

const OPERATION_NAMES = {
  bill_submission: 'Send a bill', bill_reuse: 'Reuse a control number', bill_change: 'Change a bill', bill_cancellation: 'Cancel a bill', reconciliation_request: 'Ask for reconciliation'
};

async function gepgLink(since) {
  const from = sqlTime(since);
  const [byOp] = await db.query(
    "SELECT operation, COUNT(*) AS n, COALESCE(SUM(ok), 0) AS ok, AVG(duration_ms) AS avg_ms FROM message_logs WHERE direction = 'GEPG_OUT' AND created_at >= ? GROUP BY operation ORDER BY n DESC",
    [from]
  );
  const [durations] = await db.query("SELECT duration_ms FROM message_logs WHERE direction = 'GEPG_OUT' AND duration_ms IS NOT NULL AND created_at >= ? ORDER BY duration_ms LIMIT 5000", [from]);
  const sorted = durations.map((d) => Number(d.duration_ms));
  const [hourly] = await db.query(
    "SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:00') AS hour, COUNT(*) AS n, COALESCE(SUM(ok), 0) AS ok, AVG(duration_ms) AS avg_ms FROM message_logs WHERE direction = 'GEPG_OUT' AND created_at >= ? GROUP BY hour ORDER BY hour",
    [from]
  );
  const [[lastOk]] = await db.query("SELECT MAX(created_at) AS at FROM message_logs WHERE direction = 'GEPG_OUT' AND ok = 1");
  const [lastFailRows] = await db.query("SELECT created_at AS at, error FROM message_logs WHERE direction = 'GEPG_OUT' AND ok = 0 ORDER BY id DESC LIMIT 1");
  const [replies] = await db.query(
    "SELECT ack_code, COUNT(*) AS n FROM message_logs WHERE direction = 'GEPG_OUT' AND ack_code IS NOT NULL AND created_at >= ? GROUP BY ack_code ORDER BY n DESC LIMIT 8",
    [from]
  );
  const [callbacks] = await db.query("SELECT ack_code, COUNT(*) AS n FROM message_logs WHERE direction = 'GEPG_IN' AND created_at >= ? GROUP BY ack_code ORDER BY n DESC", [from]);

  const total = byOp.reduce((a, r) => a + Number(r.n), 0);
  const ok = byOp.reduce((a, r) => a + Number(r.ok), 0);
  return {
    requests: total,
    succeeded: ok,
    failed: total - ok,
    successRate: total ? Math.round((ok / total) * 1000) / 10 : null,
    avgMs: sorted.length ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : null,
    p95Ms: percentile(sorted, 95),
    lastSuccess: lastOk.at || null,
    lastFailure: lastFailRows[0] ? { at: lastFailRows[0].at, error: lastFailRows[0].error } : null,
    byOperation: byOp.map((r) => ({ operation: OPERATION_NAMES[r.operation] || r.operation || 'Other', requests: Number(r.n), succeeded: Number(r.ok), avgMs: r.avg_ms === null ? null : Math.round(Number(r.avg_ms)) })),
    hourly: hourly.map((h) => ({ hour: h.hour, requests: Number(h.n), failed: Number(h.n) - Number(h.ok), avgMs: h.avg_ms === null ? null : Math.round(Number(h.avg_ms)) })),
    replyCodes: replies.map((r) => ({ code: r.ack_code, count: Number(r.n) })),
    callbacks: callbacks.map((r) => ({ code: r.ack_code || 'none', count: Number(r.n) }))
  };
}

async function outbox() {
  const [rows] = await db.query(
    `SELECT s.code, e.delivery_status AS status, COUNT(*) AS n, MIN(e.created_at) AS oldest
     FROM outbound_events e JOIN billing_systems s ON s.id = e.billing_system_id
     WHERE e.delivery_status IN ('PENDING', 'DEAD') GROUP BY s.code, e.delivery_status`
  );
  const pending = rows.filter((r) => r.status === 'PENDING').reduce((a, r) => a + Number(r.n), 0);
  const dead = rows.filter((r) => r.status === 'DEAD').reduce((a, r) => a + Number(r.n), 0);
  const oldest = rows.filter((r) => r.status === 'PENDING').map((r) => new Date(r.oldest).getTime()).sort((a, b) => a - b)[0];
  return {
    pending, dead,
    oldestPendingMinutes: oldest ? Math.round((Date.now() - oldest) / 60000) : null,
    bySystem: rows.map((r) => ({ system: r.code, status: r.status, count: Number(r.n) }))
  };
}

function certificate(kind) {
  const c = certificates.uploaded(kind);
  if (!c) return { installed: false };
  const days = c.validTo ? Math.floor((new Date(c.validTo) - Date.now()) / DAY) : null;
  return { installed: true, subject: c.subject, validTo: c.validTo, daysLeft: days, expired: days !== null && days < 0, usable: c.usable };
}

// everything that needs a person to look at it
async function exceptions() {
  const collate = 'COLLATE utf8mb4_general_ci';
  const [rejected] = await db.query("SELECT bill_id, external_ref, transaction_status_code AS code, created_at FROM bills WHERE status = 'REJECTED' AND created_at >= NOW() - INTERVAL 7 DAY ORDER BY created_at DESC LIMIT 10");
  const [stuckBills] = await db.query("SELECT bill_id, external_ref, created_at FROM bills WHERE status = 'PENDING' AND transaction_status_code IS NULL AND payment_control_number IS NULL AND created_at < NOW() - INTERVAL 15 MINUTE AND created_at >= NOW() - INTERVAL 7 DAY ORDER BY created_at DESC LIMIT 10");
  const [orphans] = await db.query(`SELECT p.id, p.transaction_id, p.bill_id, p.paid_amount, p.currency FROM payments p WHERE NOT EXISTS (SELECT 1 FROM bills b WHERE b.bill_id ${collate} = p.bill_id ${collate}) ORDER BY p.id DESC LIMIT 10`);
  const [failedRecon] = await db.query("SELECT reconciliation_request_id AS id, transaction_date AS day, status_code FROM reconciliation_requests r WHERE status = 'FAILED' AND created_at >= NOW() - INTERVAL 7 DAY AND NOT EXISTS (SELECT 1 FROM reconciliation_requests x WHERE x.transaction_date = r.transaction_date AND x.status = 'COMPLETED') ORDER BY created_at DESC LIMIT 10");
  const [dead] = await db.query("SELECT e.id, e.type, e.bill_id, e.last_error, s.code FROM outbound_events e JOIN billing_systems s ON s.id = e.billing_system_id WHERE e.delivery_status = 'DEAD' ORDER BY e.id DESC LIMIT 10");

  return [
    { kind: 'rejected', title: 'Bills GePG rejected (last 7 days)', items: rejected.map((r) => ({ label: r.external_ref || r.bill_id, detail: `GePG code ${r.code || 'unknown'}`, to: `/bills/${r.bill_id}`, code: r.code })) },
    { kind: 'not-sent', title: 'Bills saved but never sent to GePG', items: stuckBills.map((r) => ({ label: r.external_ref || r.bill_id, detail: 'Waiting more than 15 minutes; open it and use Submit to GePG', to: `/bills/${r.bill_id}` })) },
    { kind: 'orphan-payments', title: 'Payments with no bill on record', items: orphans.map((r) => ({ label: r.transaction_id, detail: `${r.currency} ${Number(r.paid_amount).toLocaleString()} for ${r.bill_id}`, to: `/payments/${r.id}` })) },
    { kind: 'failed-recon', title: 'Days GePG could not reconcile (last 7 days)', items: failedRecon.map((r) => ({ label: dayOf(r.day), detail: r.status_code ? `GePG code ${r.status_code}` : 'No answer from GePG', to: `/reconciliation/${r.id}` })) },
    { kind: 'dead-events', title: 'Events a billing system never received', items: dead.map((r) => ({ label: `${r.code}: ${r.type}`, detail: r.last_error || r.bill_id || '', to: '/outbox' })) }
  ];
}

async function overview({ hours = 24 } = {}) {
  const span = Math.min(Math.max(Number(hours) || 24, 1), 24 * 14);
  const since = new Date(Date.now() - span * 3600000);
  const [link, box, ex, open, settingsNow, rec] = await Promise.all([
    gepgLink(since), outbox(), exceptions(), alerts.active(), automation.getSettings(), automation.status()
  ]);
  const exceptionCount = ex.reduce((a, g) => a + g.items.length, 0);

  const reasons = [];
  let level = 'ok';
  const raise = (to, why) => {
    if (to === 'critical') level = 'critical';
    else if (level === 'ok') level = 'warning';
    reasons.push(why);
  };
  open.filter((a) => a.severity === 'critical').forEach((a) => raise('critical', a.title));
  open.filter((a) => a.severity === 'warning').forEach((a) => raise('warning', a.title));
  if (!reasons.length && link.requests >= 3 && link.successRate !== null && link.successRate < 50) raise('critical', `Only ${link.successRate}% of requests to GePG worked`);
  if (exceptionCount > 0) raise('warning', `${exceptionCount} item${exceptionCount === 1 ? '' : 's'} need a look`);

  return {
    status: level, reasons, hours: span, environment: settings.get('gepg_environment'),
    gepg: link, outbox: box, certificates: { signing: certificate('signing'), gepgPublic: certificate('gepg-public') }, reconciliation: rec,
    alerts: open, exceptions: ex, exceptionCount, automation: settingsNow, channels: digest.channelStatus(), generatedAt: new Date()
  };
}

module.exports = { overview, exceptions, gepgLink };
