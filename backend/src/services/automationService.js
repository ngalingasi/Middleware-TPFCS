// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Automation settings and the automatic daily reconciliation
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const timezone = require('../utils/timezone');
const reconciliationService = require('./reconciliationService');
const reportService = require('./reportService');

// GePG wants the previous day's request sent between 06:00 and 23:59
const TIME_PATTERN = /^(0[6-9]|1\d|2[0-3]):[0-5]\d$/;

async function getSettings() {
  const [[row]] = await db.query('SELECT * FROM automation_settings WHERE id = 1');
  return {
    autoRecon: {
      enabled: !!row.auto_recon_enabled,
      time: row.auto_recon_time,
      retryMinutes: row.auto_recon_retry_minutes,
      maxTries: row.auto_recon_max_tries
    },
    alerts: {
      enabled: !!row.alerts_enabled,
      gepg: !!row.alert_gepg,
      events: !!row.alert_events,
      recon: !!row.alert_recon,
      cert: !!row.alert_cert,
      certDays: row.alert_cert_days
    },
    updatedBy: row.updated_by,
    updatedAt: row.updated_at
  };
}

function validate(input) {
  const a = input.autoRecon || {};
  if (a.time !== undefined && !TIME_PATTERN.test(a.time)) return 'The time must be HH:MM between 06:00 and 23:59, for example 06:30';
  if (a.retryMinutes !== undefined && !(Number.isInteger(a.retryMinutes) && a.retryMinutes >= 5 && a.retryMinutes <= 240)) return 'Retry every 5 to 240 minutes';
  if (a.maxTries !== undefined && !(Number.isInteger(a.maxTries) && a.maxTries >= 1 && a.maxTries <= 24)) return 'Try 1 to 24 times a day';
  const al = input.alerts || {};
  if (al.certDays !== undefined && !(Number.isInteger(al.certDays) && al.certDays >= 1 && al.certDays <= 365)) return 'Warn 1 to 365 days before the certificate expires';
  return null;
}

async function saveSettings(input, actor) {
  const cur = await getSettings();
  const a = { ...cur.autoRecon, ...(input.autoRecon || {}) };
  const al = { ...cur.alerts, ...(input.alerts || {}) };
  await db.query(
    `UPDATE automation_settings SET auto_recon_enabled = ?, auto_recon_time = ?, auto_recon_retry_minutes = ?, auto_recon_max_tries = ?,
       alerts_enabled = ?, alert_gepg = ?, alert_events = ?, alert_recon = ?, alert_cert = ?, alert_cert_days = ?, updated_by = ? WHERE id = 1`,
    [a.enabled ? 1 : 0, a.time, a.retryMinutes, a.maxTries, al.enabled ? 1 : 0, al.gepg ? 1 : 0, al.events ? 1 : 0, al.recon ? 1 : 0, al.cert ? 1 : 0, al.certDays, actor || null]
  );
  return getSettings();
}

// ---------------------------------------------------------------------------
// The automatic reconciliation: yesterday's request goes out after the set time and is repeated until GePG answers
// ---------------------------------------------------------------------------

const MINUTE = 60000;
// an accepted request normally gets its result within minutes; after this long we ask again
const RESULT_WAIT_MINUTES = 180;

// what the job would do now, without doing it (also shown on the Reconciliation page)
async function plan(now = new Date()) {
  const cfg = (await getSettings()).autoRecon;
  const date = timezone.today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const [h, m] = cfg.time.split(':').map(Number);
  const due = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0);

  const [rows] = await db.query(
    'SELECT status, auto, created_at FROM reconciliation_requests WHERE transaction_date = ? ORDER BY created_at DESC',
    [date]
  );
  const done = rows.some((r) => r.status === 'COMPLETED');
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tries = rows.filter((r) => r.auto && new Date(r.created_at) >= todayStart).length;
  const last = rows[0] ? new Date(rows[0].created_at) : null;
  const sinceLast = last ? (now - last) / MINUTE : Infinity;

  const base = { cfg, date, tries, done, nextTime: due };
  if (!cfg.enabled) return { ...base, action: 'off' };
  if (done) return { ...base, action: 'done' };
  if (now < due) return { ...base, action: 'wait', reason: `Waiting for ${cfg.time}` };
  if (tries >= cfg.maxTries) return { ...base, action: 'gave-up', reason: `Tried ${tries} times today` };
  if (rows[0] && ['PENDING', 'PROCESSING'].includes(rows[0].status) && sinceLast < RESULT_WAIT_MINUTES) return { ...base, action: 'wait', reason: 'Waiting for GePG\'s result' };
  if (rows[0] && rows[0].status === 'FAILED' && sinceLast < cfg.retryMinutes) return { ...base, action: 'wait', reason: `Trying again ${cfg.retryMinutes} minutes after the last attempt` };
  return { ...base, action: 'send' };
}

async function autoReconTick(now = new Date()) {
  const p = await plan(now);
  if (p.action !== 'send') return p;
  if (reconciliationService.validateDate(p.date)) return { ...p, action: 'invalid-date' };
  try {
    const result = await reconciliationService.request(p.date, { auto: true });
    console.log(`Automatic reconciliation for ${p.date}: ${result.ok ? 'accepted by GePG' : result.message}`);
    return { ...p, action: 'sent', result };
  } catch (error) {
    console.error(`Automatic reconciliation for ${p.date} failed: ${error.message}`);
    return { ...p, action: 'error', error: error.message };
  }
}

function startAutoReconciliation() {
  const run = () => autoReconTick().catch((error) => console.error('Automatic reconciliation failed:', error.message));
  setTimeout(run, 45 * 1000).unref();
  setInterval(run, MINUTE).unref();
}

// for the Reconciliation page
async function status() {
  const settings = await getSettings();
  const p = await plan();
  const [[last]] = await db.query('SELECT reconciliation_request_id, transaction_date, status, status_code, differences, created_at FROM reconciliation_requests WHERE auto = 1 ORDER BY created_at DESC LIMIT 1');
  return {
    settings,
    forDate: p.date,
    action: p.action,
    reason: p.reason || null,
    triesToday: p.tries,
    done: p.done,
    lastAuto: last ? { ...last, transaction_date: last.transaction_date instanceof Date ? timezone.today(last.transaction_date) : last.transaction_date } : null
  };
}

module.exports = { getSettings, saveSettings, validate, plan, autoReconTick, startAutoReconciliation, status, differenceCount: reportService.differenceCount };
