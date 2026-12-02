// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: what happened today, sent by email and/or SMS to the chosen recipients
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const timezone = require('../utils/timezone');
const phone = require('../utils/phone');
const settings = require('./settingsService');
const emailService = require('./emailService');
const smsService = require('./smsService');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Templates. Only text staff changed is stored; anything not stored uses these.
// ---------------------------------------------------------------------------

const DEFAULT_TEMPLATES = {
  email: {
    subject: 'Daily digest {{date}}: {{payments_count}} payments, {{bills_created}} new bills',
    body: [
      'Hello {{first_name}},',
      '',
      "Here is the summary for {{date}} ({{scope}}), up to {{time}}.",
      '',
      '{{summary_table}}',
      '',
      '{{by_system_table}}',
      '',
      '{{by_channel_table}}',
      '',
      'Regards,',
      '{{institution}}'
    ].join('\n')
  },
  sms: {
    subject: null,
    body: '{{institution}} {{date}}: {{bills_created}} bills, {{payments_count}} payments ({{payments_total}}). Open bills {{bills_open}}. Undelivered {{pending_events}}.'
  }
};

// every placeholder staff may use; 'block' ones are generated tables
const VARIABLES = [
  { key: 'name', label: 'Recipient name', example: 'Amina Hassan', kind: 'text' },
  { key: 'first_name', label: 'Recipient first name', example: 'Amina', kind: 'text' },
  { key: 'date', label: 'Date of the report', example: '01 Dec 2026', kind: 'text' },
  { key: 'time', label: 'Time the report was made', example: '18:00', kind: 'text' },
  { key: 'institution', label: 'Institution name', example: 'Tanzania Police Force', kind: 'text' },
  { key: 'scope', label: 'What the report covers', example: 'All billing systems', kind: 'text' },
  { key: 'bills_created', label: 'Bills created today', example: '12', kind: 'text' },
  { key: 'bills_created_amount', label: 'Value of bills created today', example: 'TZS 4,500,000', kind: 'text' },
  { key: 'bills_paid', label: 'Bills fully paid today', example: '5', kind: 'text' },
  { key: 'bills_rejected', label: 'Bills GePG rejected today', example: '0', kind: 'text' },
  { key: 'bills_cancelled', label: 'Bills cancelled today', example: '1', kind: 'text' },
  { key: 'bills_expired', label: 'Bills that expired today', example: '2', kind: 'text' },
  { key: 'bills_open', label: 'Bills waiting for payment', example: '30', kind: 'text' },
  { key: 'bills_pending', label: 'Bills not yet accepted by GePG', example: '1', kind: 'text' },
  { key: 'bills_expiring_tomorrow', label: 'Bills expiring tomorrow', example: '4', kind: 'text' },
  { key: 'payments_count', label: 'Payments received today', example: '8', kind: 'text' },
  { key: 'payments_total', label: 'Value of payments today', example: 'TZS 3,200,000', kind: 'text' },
  { key: 'payments_online', label: 'Online payments today', example: '3', kind: 'text' },
  { key: 'payments_offline', label: 'Offline payments today', example: '5', kind: 'text' },
  { key: 'pending_events', label: 'Events still being delivered to billing systems', example: '0', kind: 'text' },
  { key: 'failed_events', label: 'Events that could not be delivered', example: '0', kind: 'text' },
  { key: 'gepg_errors', label: 'Problems talking to GePG today', example: '0', kind: 'text' },
  { key: 'reconciliation', label: 'Latest reconciliation', example: '30 Nov 2026: COMPLETED', kind: 'text' },
  { key: 'summary_table', label: 'Table: the key figures', example: '', kind: 'block' },
  { key: 'by_system_table', label: 'Table: payments by billing system', example: '', kind: 'block' },
  { key: 'by_channel_table', label: 'Table: payments by channel and bank', example: '', kind: 'block' }
];
const KNOWN = new Set(VARIABLES.map((v) => v.key));
const BLOCKS = new Set(VARIABLES.filter((v) => v.kind === 'block').map((v) => v.key));
const TOKEN = /\{\{\s*([a-z_]+)\s*\}\}/gi;

function unknownPlaceholders(text) {
  const found = new Set();
  String(text || '').replace(TOKEN, (_, key) => { if (!KNOWN.has(key.toLowerCase())) found.add(key); return ''; });
  return [...found];
}

async function getTemplate(channel) {
  const [rows] = await db.query('SELECT subject, body, updated_by, updated_at FROM digest_templates WHERE channel = ?', [channel]);
  const def = DEFAULT_TEMPLATES[channel];
  if (!rows[0]) return { channel, subject: def.subject, body: def.body, isDefault: true, updatedBy: null, updatedAt: null };
  return { channel, subject: rows[0].subject || def.subject, body: rows[0].body, isDefault: false, updatedBy: rows[0].updated_by, updatedAt: rows[0].updated_at };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const formatDay = (d) => `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
const formatTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const sqlTime = (d) => `${timezone.today(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const num = (n) => Number(n || 0).toLocaleString('en-US');

// { TZS: 1200 } -> "TZS 1,200"; several currencies are shown side by side, never added together
function money(map) {
  const entries = Object.entries(map || {}).filter(([, v]) => Number(v) !== 0);
  if (entries.length === 0) return 'TZS 0';
  return entries.map(([ccy, v]) => `${ccy} ${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`).join(' + ');
}

const escapeHtml = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ---------------------------------------------------------------------------
// The figures
// ---------------------------------------------------------------------------

function addMoney(target, ccy, value) {
  const key = ccy || 'TZS';
  target[key] = (target[key] || 0) + Number(value || 0);
}

// systemId: only that billing system's bills (null = everything)
async function collect(now = new Date(), systemId = null) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(start.getTime() + 86400000);
  const dayAfter = new Date(start.getTime() + 2 * 86400000);
  const from = sqlTime(start);
  const to = sqlTime(now);
  const sys = systemId ? ' AND billing_system_id = ?' : '';
  const sysParam = systemId ? [systemId] : [];
  // bill ids are text in two tables whose collations can differ (MySQL 8), so they are compared explicitly
  const payScope = systemId ? ' AND p.bill_id COLLATE utf8mb4_general_ci IN (SELECT bill_id COLLATE utf8mb4_general_ci FROM bills WHERE billing_system_id = ?)' : '';

  const [created] = await db.query(
    `SELECT origin, currency, COUNT(*) AS n, COALESCE(SUM(bill_amount), 0) AS amount FROM bills WHERE created_at >= ? AND created_at <= ?${sys} GROUP BY origin, currency`,
    [from, to, ...sysParam]
  );
  const [changed] = await db.query(
    `SELECT status, COUNT(*) AS n FROM bills WHERE updated_at >= ? AND updated_at <= ? AND status IN ('PAID','REJECTED','CANCELLED','EXPIRED')${sys} GROUP BY status`,
    [from, to, ...sysParam]
  );
  const [standing] = await db.query(`SELECT status, COUNT(*) AS n FROM bills WHERE status IN ('PENDING','APPROVED')${sys} GROUP BY status`, sysParam);
  const [[expiring]] = await db.query(
    `SELECT COUNT(*) AS n FROM bills WHERE status = 'APPROVED' AND bill_expiry_date >= ? AND bill_expiry_date < ?${sys}`,
    [sqlTime(tomorrow), sqlTime(dayAfter), ...sysParam]
  );
  const [paid] = await db.query(
    `SELECT p.payment_type, p.currency, p.used_payment_channel AS channel, p.psp_name AS psp, COUNT(*) AS n, COALESCE(SUM(p.paid_amount), 0) AS amount
     FROM payments p WHERE p.transaction_datetime >= ? AND p.transaction_datetime <= ?${payScope}
     GROUP BY p.payment_type, p.currency, p.used_payment_channel, p.psp_name`,
    [from, to, ...sysParam]
  );
  const [bySystem] = await db.query(
    `SELECT COALESCE(s.code, '(dashboard)') AS code, p.currency, COUNT(*) AS n, COALESCE(SUM(p.paid_amount), 0) AS amount
     FROM payments p
     LEFT JOIN bills b ON b.bill_id COLLATE utf8mb4_general_ci = p.bill_id COLLATE utf8mb4_general_ci
     LEFT JOIN billing_systems s ON s.id = b.billing_system_id
     WHERE p.transaction_datetime >= ? AND p.transaction_datetime <= ?${payScope}
     GROUP BY s.code, p.currency ORDER BY amount DESC`,
    [from, to, ...sysParam]
  );
  const [events] = await db.query(
    `SELECT delivery_status, COUNT(*) AS n FROM outbound_events WHERE delivery_status IN ('PENDING','DEAD')${sys} GROUP BY delivery_status`,
    sysParam
  );

  const stats = {
    from, to, systemId,
    bills: { created: 0, createdAmount: {}, byOrigin: { api: 0, dashboard: 0 }, paid: 0, rejected: 0, cancelled: 0, expired: 0, open: 0, pending: 0, expiringTomorrow: Number(expiring.n) },
    payments: { count: 0, total: {}, online: 0, offline: 0, byChannel: [], bySystem: [] },
    events: { pending: 0, dead: 0 },
    reconciliation: null,
    gepgErrors: null
  };

  for (const r of created) {
    stats.bills.created += Number(r.n);
    stats.bills.byOrigin[r.origin] = (stats.bills.byOrigin[r.origin] || 0) + Number(r.n);
    addMoney(stats.bills.createdAmount, r.currency, r.amount);
  }
  for (const r of changed) stats.bills[r.status.toLowerCase()] = Number(r.n);
  for (const r of standing) stats.bills[r.status === 'APPROVED' ? 'open' : 'pending'] = Number(r.n);

  const channels = new Map();
  for (const r of paid) {
    stats.payments.count += Number(r.n);
    addMoney(stats.payments.total, r.currency, r.amount);
    if (r.payment_type === 'ONLINE') stats.payments.online += Number(r.n); else stats.payments.offline += Number(r.n);
    const key = `${r.channel || '-'}|${r.psp || '-'}|${r.currency}`;
    const row = channels.get(key) || { channel: r.channel || '-', psp: r.psp || '-', currency: r.currency || 'TZS', count: 0, amount: 0 };
    row.count += Number(r.n);
    row.amount += Number(r.amount);
    channels.set(key, row);
  }
  stats.payments.byChannel = [...channels.values()].sort((a, b) => b.amount - a.amount);
  stats.payments.bySystem = bySystem.map((r) => ({ code: r.code, currency: r.currency || 'TZS', count: Number(r.n), amount: Number(r.amount) }));
  for (const r of events) stats.events[r.delivery_status === 'DEAD' ? 'dead' : 'pending'] = Number(r.n);

  if (!systemId) {
    // bridge-wide facts that do not belong to one billing system
    const [[recon]] = await db.query('SELECT transaction_date, status, status_code FROM reconciliation_requests ORDER BY created_at DESC LIMIT 1');
    if (recon) {
      const d = recon.transaction_date instanceof Date ? recon.transaction_date : new Date(recon.transaction_date);
      stats.reconciliation = { date: formatDay(d), status: recon.status, code: recon.status_code };
    }
    const [[out]] = await db.query("SELECT COUNT(*) AS n FROM message_logs WHERE direction = 'GEPG_OUT' AND ok = 0 AND created_at >= ? AND created_at <= ?", [from, to]);
    const [[inn]] = await db.query("SELECT COUNT(*) AS n FROM message_logs WHERE direction = 'GEPG_IN' AND ack_code IS NOT NULL AND ack_code <> '7101' AND created_at >= ? AND created_at <= ?", [from, to]);
    stats.gepgErrors = Number(out.n) + Number(inn.n);
  }
  return stats;
}

const isQuiet = (stats) => stats.bills.created === 0 && stats.payments.count === 0 && stats.bills.paid === 0;

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const TABLE = 'border-collapse:collapse;width:100%;font-size:14px;margin:4px 0 12px';
const TH = 'text-align:left;padding:6px 8px;background:#f3f4f6;border:1px solid #e5e7eb';
const TD = 'padding:6px 8px;border:1px solid #e5e7eb';
const TDR = `${TD};text-align:right`;

function htmlTable(title, head, rows) {
  if (rows.length === 0) return `<p style="margin:4px 0 12px"><strong>${escapeHtml(title)}</strong><br>Nothing today.</p>`;
  return `<p style="margin:12px 0 4px"><strong>${escapeHtml(title)}</strong></p><table style="${TABLE}"><tr>${head.map((h, i) => `<th style="${TH}${i ? ';text-align:right' : ''}">${escapeHtml(h)}</th>`).join('')}</tr>`
    + rows.map((r) => `<tr>${r.map((c, i) => `<td style="${i ? TDR : TD}">${escapeHtml(c)}</td>`).join('')}</tr>`).join('') + '</table>';
}

function blocks(stats) {
  const b = stats.bills;
  const p = stats.payments;
  const summary = [
    ['Bills created', `${num(b.created)} (${money(b.createdAmount)})`],
    ['  from billing systems / dashboard', `${num(b.byOrigin.api)} / ${num(b.byOrigin.dashboard)}`],
    ['Bills paid in full', num(b.paid)],
    ['Bills rejected / cancelled / expired', `${num(b.rejected)} / ${num(b.cancelled)} / ${num(b.expired)}`],
    ['Bills waiting for payment', num(b.open)],
    ['Bills expiring tomorrow', num(b.expiringTomorrow)],
    ['Payments received', `${num(p.count)} (${money(p.total)})`],
    ['  online / offline', `${num(p.online)} / ${num(p.offline)}`],
    ['Events still being delivered', num(stats.events.pending)],
    ['Events that could not be delivered', num(stats.events.dead)]
  ];
  if (stats.gepgErrors !== null) summary.push(['Problems talking to GePG', num(stats.gepgErrors)]);
  if (stats.reconciliation) summary.push(['Latest reconciliation', `${stats.reconciliation.date}: ${stats.reconciliation.status}${stats.reconciliation.code ? ` (${stats.reconciliation.code})` : ''}`]);

  const systemRows = p.bySystem.map((r) => [r.code, num(r.count), `${r.currency} ${num(r.amount)}`]);
  const channelRows = p.byChannel.map((r) => [`${r.channel}${r.psp !== '-' ? ` - ${r.psp}` : ''}`, num(r.count), `${r.currency} ${num(r.amount)}`]);

  return {
    html: {
      summary_table: `<table style="${TABLE}">${summary.map(([k, v]) => `<tr><td style="${TD}">${escapeHtml(k).replace(/^ {2}/, '&nbsp;&nbsp;&nbsp;')}</td><td style="${TDR}"><strong>${escapeHtml(v)}</strong></td></tr>`).join('')}</table>`,
      by_system_table: htmlTable('Payments by billing system', ['Billing system', 'Payments', 'Amount'], systemRows),
      by_channel_table: htmlTable('Payments by channel and bank', ['Channel', 'Payments', 'Amount'], channelRows)
    },
    text: {
      summary_table: summary.map(([k, v]) => `${k.trim()}: ${v}`).join('; '),
      by_system_table: systemRows.map((r) => `${r[0]} ${r[1]}`).join(', ') || 'no payments',
      by_channel_table: channelRows.map((r) => `${r[0]} ${r[1]}`).join(', ') || 'no payments'
    }
  };
}

function variablesFor(stats, { name, scopeName }, now = new Date()) {
  const b = stats.bills;
  const p = stats.payments;
  const display = String(name || '').trim();
  return {
    name: display || 'there',
    first_name: display.split(/\s+/)[0] || 'there',
    date: formatDay(now),
    time: formatTime(now),
    institution: settings.get('gepg_sp_name') || 'GePG Bridge',
    scope: scopeName || 'All billing systems',
    bills_created: num(b.created),
    bills_created_amount: money(b.createdAmount),
    bills_paid: num(b.paid),
    bills_rejected: num(b.rejected),
    bills_cancelled: num(b.cancelled),
    bills_expired: num(b.expired),
    bills_open: num(b.open),
    bills_pending: num(b.pending),
    bills_expiring_tomorrow: num(b.expiringTomorrow),
    payments_count: num(p.count),
    payments_total: money(p.total),
    payments_online: num(p.online),
    payments_offline: num(p.offline),
    pending_events: num(stats.events.pending),
    failed_events: num(stats.events.dead),
    gepg_errors: stats.gepgErrors === null ? 'n/a' : num(stats.gepgErrors),
    reconciliation: stats.reconciliation ? `${stats.reconciliation.date}: ${stats.reconciliation.status}` : 'none yet'
  };
}

// plain text with {{placeholders}} -> text
function renderText(template, vars, blockText) {
  return String(template || '').replace(TOKEN, (_, key) => {
    const k = key.toLowerCase();
    if (BLOCKS.has(k)) return blockText[k] || '';
    return k in vars ? String(vars[k]) : '';
  });
}

// plain text with {{placeholders}} -> safe HTML: the text is escaped, tables are inserted as they are
function renderHtml(template, vars, blockHtml) {
  const escaped = escapeHtml(template).replace(TOKEN, (_, key) => {
    const k = key.toLowerCase();
    if (BLOCKS.has(k)) return blockHtml[k] || '';
    return k in vars ? escapeHtml(vars[k]) : '';
  });
  return escaped.replace(/\r?\n/g, '<br>');
}

function wrapEmail(bodyHtml, vars) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:auto;color:#1f2937">
<div style="background:#1e3a8a;color:#fff;padding:14px 20px;border-radius:8px 8px 0 0;font-size:16px;font-weight:bold">${escapeHtml(vars.institution)}</div>
<div style="border:1px solid #e5e7eb;border-top:0;padding:20px;border-radius:0 0 8px 8px;font-size:14px;line-height:1.5">${bodyHtml}</div>
<p style="color:#9ca3af;font-size:12px;text-align:center;margin-top:12px">Sent automatically by the GePG Bridge at ${escapeHtml(vars.time)}.</p>
</div>`;
}

// GSM-7 messages hold 160 characters (153 per part when split); anything else makes the message Unicode (70 / 67)
const GSM7 = /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/;
function smsLength(text) {
  const unicode = !GSM7.test(text);
  const single = unicode ? 70 : 160;
  const part = unicode ? 67 : 153;
  const chars = [...text].length;
  return { chars, unicode, segments: chars === 0 ? 0 : chars <= single ? 1 : Math.ceil(chars / part) };
}

// render one channel for one recipient
async function renderFor(channel, stats, who, now = new Date(), override = null) {
  const template = override || await getTemplate(channel);
  const vars = variablesFor(stats, who, now);
  const b = blocks(stats);
  if (channel === 'sms') {
    const message = renderText(template.body, vars, b.text).replace(/\s+/g, ' ').trim();
    return { channel, message, length: smsLength(message) };
  }
  const subject = renderText(template.subject, vars, b.text).replace(/\s+/g, ' ').trim();
  const html = wrapEmail(renderHtml(template.body, vars, b.html), vars);
  return { channel, subject, html };
}

// ---------------------------------------------------------------------------
// Who, and how
// ---------------------------------------------------------------------------

function channelStatus() {
  return {
    email: {
      configured: !!(process.env.SMTP_HOST && (process.env.EMAIL_FROM || process.env.SMTP_USER)),
      detail: process.env.SMTP_HOST ? `Mail server ${process.env.SMTP_HOST}` : 'SMTP_HOST is not set in .env on this server'
    },
    sms: {
      configured: !!(process.env.BRANDBOX_API_KEY && process.env.BRANDBOX_API_SECRET && process.env.BRANDBOX_SENDER_NAME),
      detail: process.env.BRANDBOX_API_KEY ? 'BrandBox SMS' : 'BRANDBOX_API_KEY, BRANDBOX_API_SECRET and BRANDBOX_SENDER_NAME are not all set in .env on this server'
    }
  };
}

// a recipient row with the user's current name, email and mobile filled in
async function resolveRecipient(row) {
  const out = {
    id: row.id, kind: row.user_id ? 'user' : 'contact', userId: row.user_id || null,
    name: row.name, email: row.email, mobile: row.mobile,
    sendEmail: !!row.send_email, sendSms: !!row.send_sms, sendAlerts: !!row.send_alerts,
    billingSystemId: row.billing_system_id || null, active: !!row.active, inactiveUser: false
  };
  if (row.user_id) {
    const [[user]] = await db.query('SELECT full_name, email, mobile, status FROM users WHERE id = ?', [row.user_id]);
    if (!user) { out.name = '(deleted user)'; out.inactiveUser = true; return out; }
    out.name = user.full_name;
    out.email = user.email;
    out.mobile = user.mobile;
    out.inactiveUser = user.status !== 'ACTIVE';
  }
  return out;
}

async function listRecipients() {
  const [rows] = await db.query(
    `SELECT r.*, s.code AS system_code, s.name AS system_name FROM digest_recipients r LEFT JOIN billing_systems s ON s.id = r.billing_system_id ORDER BY r.created_at, r.id`
  );
  const out = [];
  for (const row of rows) {
    const r = await resolveRecipient(row);
    r.billingSystemCode = row.system_code || null;
    r.billingSystemName = row.system_name || null;
    const problems = [];
    if (r.inactiveUser) problems.push('This user is not active, so nothing is sent');
    if (r.sendEmail && !EMAIL_PATTERN.test(r.email || '')) problems.push('Email is on, but there is no valid email address');
    if (r.sendSms && !phone.normalize(r.mobile)) problems.push(r.kind === 'user' ? 'SMS is on, but the user has no valid mobile number (add it on the Users page)' : 'SMS is on, but there is no valid mobile number');
    r.problems = problems;
    out.push(r);
  }
  return out;
}

async function scopeNameFor(systemId) {
  if (!systemId) return null;
  const [[s]] = await db.query('SELECT code, name FROM billing_systems WHERE id = ?', [systemId]);
  return s ? `${s.code} - ${s.name}` : null;
}

async function withRetry(fn, delayMs = 20000) {
  try {
    return await fn();
  } catch (first) {
    await new Promise((r) => setTimeout(r, delayMs));
    return fn().catch(() => { throw first; });
  }
}

async function record(runId, recipient, channel, address, status, error, extra = {}) {
  await db.query(
    'INSERT INTO digest_deliveries (run_id, recipient_id, recipient_name, channel, address, status, error, subject, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [runId, recipient.id || null, recipient.name || null, channel, address || null, status, error ? String(error).slice(0, 500) : null, extra.subject || null, extra.message || null]
  );
  return { channel, status, error: error || null, address: address || null };
}

// sends the digest to one recipient on the channels they chose; returns one result per channel
async function deliver(recipient, stats, { runId = null, now = new Date(), retryDelayMs = 20000 } = {}) {
  const results = [];
  const status = channelStatus();
  const who = { name: recipient.name, scopeName: await scopeNameFor(recipient.billingSystemId) };

  if (recipient.inactiveUser) {
    return [await record(runId, recipient, 'email', null, 'SKIPPED', 'The user is not active')];
  }

  if (recipient.sendEmail) {
    const address = recipient.email;
    if (!EMAIL_PATTERN.test(address || '')) results.push(await record(runId, recipient, 'email', address, 'FAILED', 'No valid email address'));
    else if (!status.email.configured) results.push(await record(runId, recipient, 'email', address, 'FAILED', 'Email is not set up on this server (SMTP_HOST in .env)'));
    else {
      const mail = await renderFor('email', stats, who, now);
      try {
        await withRetry(() => emailService.sendEmail(address, mail.subject, mail.html), retryDelayMs);
        results.push(await record(runId, recipient, 'email', address, 'SENT', null, { subject: mail.subject }));
      } catch (error) {
        results.push(await record(runId, recipient, 'email', address, 'FAILED', error.message, { subject: mail.subject }));
      }
    }
  }

  if (recipient.sendSms) {
    const number = phone.normalize(recipient.mobile);
    if (!number) results.push(await record(runId, recipient, 'sms', recipient.mobile, 'FAILED', 'No valid mobile number'));
    else if (!status.sms.configured) results.push(await record(runId, recipient, 'sms', number, 'FAILED', 'SMS is not set up on this server (BRANDBOX_* in .env)'));
    else {
      const sms = await renderFor('sms', stats, who, now);
      try {
        const outcome = await smsService.sendSmsBrandBox(sms.message, number);
        if (!outcome.success) throw new Error((outcome.failed[0] && outcome.failed[0].error) || 'The SMS was not accepted');
        results.push(await record(runId, recipient, 'sms', number, 'SENT', null, { message: sms.message }));
      } catch (error) {
        results.push(await record(runId, recipient, 'sms', number, 'FAILED', error.message, { message: sms.message }));
      }
    }
  }
  return results;
}

// Sends one ready-made message (an alert) to a recipient on the channels they chose. smsText is optional: no SMS without it.
async function sendCustom(recipient, { subject, html, smsText = null }, { retryDelayMs = 5000 } = {}) {
  if (recipient.inactiveUser) return [];
  const status = channelStatus();
  const results = [];
  if (recipient.sendEmail) {
    const address = recipient.email;
    if (!EMAIL_PATTERN.test(address || '')) results.push(await record(null, recipient, 'email', address, 'FAILED', 'No valid email address', { subject }));
    else if (!status.email.configured) results.push(await record(null, recipient, 'email', address, 'FAILED', 'Email is not set up on this server (SMTP_HOST in .env)', { subject }));
    else {
      try {
        await withRetry(() => emailService.sendEmail(address, subject, html), retryDelayMs);
        results.push(await record(null, recipient, 'email', address, 'SENT', null, { subject }));
      } catch (error) {
        results.push(await record(null, recipient, 'email', address, 'FAILED', error.message, { subject }));
      }
    }
  }
  if (recipient.sendSms && smsText) {
    const number = phone.normalize(recipient.mobile);
    if (!number) results.push(await record(null, recipient, 'sms', recipient.mobile, 'FAILED', 'No valid mobile number', { message: smsText }));
    else if (!status.sms.configured) results.push(await record(null, recipient, 'sms', number, 'FAILED', 'SMS is not set up on this server (BRANDBOX_* in .env)', { message: smsText }));
    else {
      try {
        const outcome = await smsService.sendSmsBrandBox(smsText, number);
        if (!outcome.success) throw new Error((outcome.failed[0] && outcome.failed[0].error) || 'The SMS was not accepted');
        results.push(await record(null, recipient, 'sms', number, 'SENT', null, { message: smsText }));
      } catch (error) {
        results.push(await record(null, recipient, 'sms', number, 'FAILED', error.message, { message: smsText }));
      }
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// Settings, runs, history
// ---------------------------------------------------------------------------

async function getSettings() {
  const [[row]] = await db.query('SELECT enabled, send_time, days, send_empty, updated_by, updated_at FROM digest_settings WHERE id = 1');
  return {
    enabled: !!(row && row.enabled),
    sendTime: row ? row.send_time : '18:00',
    days: row ? row.days : 'every',
    sendEmpty: row ? !!row.send_empty : true,
    updatedBy: row ? row.updated_by : null,
    updatedAt: row ? row.updated_at : null
  };
}

function validateSettings(input) {
  if (input.sendTime !== undefined && !TIME_PATTERN.test(input.sendTime)) return 'The time must be HH:MM, for example 18:00';
  if (input.days !== undefined && !['every', 'weekdays'].includes(input.days)) return 'Days must be every day or weekdays';
  return null;
}

async function saveSettings(input, actor) {
  const current = await getSettings();
  const next = {
    enabled: input.enabled !== undefined ? !!input.enabled : current.enabled,
    sendTime: input.sendTime !== undefined ? input.sendTime : current.sendTime,
    days: input.days !== undefined ? input.days : current.days,
    sendEmpty: input.sendEmpty !== undefined ? !!input.sendEmpty : current.sendEmpty
  };
  await db.query('UPDATE digest_settings SET enabled = ?, send_time = ?, days = ?, send_empty = ?, updated_by = ? WHERE id = 1',
    [next.enabled ? 1 : 0, next.sendTime, next.days, next.sendEmpty ? 1 : 0, actor || null]);
  return getSettings();
}

// when the next scheduled digest goes out, or null when switched off
function nextRun(cfg, now = new Date()) {
  if (!cfg.enabled) return null;
  const [h, m] = cfg.sendTime.split(':').map(Number);
  for (let add = 0; add < 8; add++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m, 0);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (cfg.days === 'weekdays' && weekend) continue;
    if (day > now) return day;
  }
  return null;
}

// Sends the digest to every active recipient. Scheduled runs claim their day first (unique), so it goes out once.
async function runDigest({ kind = 'manual', actor = null, now = new Date(), retryDelayMs = 20000 } = {}) {
  const cfg = await getSettings();
  const scheduledFor = kind === 'schedule' ? timezone.today(now) : null;
  let runId;
  try {
    const [res] = await db.query('INSERT INTO digest_runs (scheduled_for, trigger_kind, triggered_by) VALUES (?, ?, ?)', [scheduledFor, kind, actor]);
    runId = res.insertId;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return { skipped: true, reason: 'Already sent today' };
    throw error;
  }

  const all = await listRecipients();
  const recipients = all.filter((r) => r.active);
  const cache = new Map();
  let sent = 0;
  let failed = 0;
  for (const r of recipients) {
    if (!cache.has(r.billingSystemId)) cache.set(r.billingSystemId, await collect(now, r.billingSystemId));
    const stats = cache.get(r.billingSystemId);
    let results;
    if (!cfg.sendEmpty && isQuiet(stats)) {
      results = [await record(runId, r, r.sendEmail ? 'email' : 'sms', null, 'SKIPPED', 'Nothing happened today and "send even when nothing happened" is off')];
    } else {
      results = await deliver(r, stats, { runId, now, retryDelayMs });
    }
    sent += results.filter((x) => x.status === 'SENT').length;
    failed += results.filter((x) => x.status === 'FAILED').length;
  }
  await db.query('UPDATE digest_runs SET finished_at = NOW(), recipients = ?, sent = ?, failed = ? WHERE id = ?', [recipients.length, sent, failed, runId]);
  return { runId, recipients: recipients.length, sent, failed };
}

async function history({ page = 1, limit = 20 } = {}) {
  const offset = (page - 1) * limit;
  const [[count]] = await db.query('SELECT COUNT(*) AS total FROM digest_runs');
  const [runs] = await db.query('SELECT * FROM digest_runs ORDER BY id DESC LIMIT ? OFFSET ?', [limit, offset]);
  const ids = runs.map((r) => r.id);
  const [deliveries] = ids.length ? await db.query('SELECT * FROM digest_deliveries WHERE run_id IN (?) ORDER BY id', [ids]) : [[]];
  const [tests] = await db.query('SELECT * FROM digest_deliveries WHERE run_id IS NULL ORDER BY id DESC LIMIT 20');
  return {
    runs: runs.map((r) => ({ ...r, deliveries: deliveries.filter((d) => d.run_id === r.id) })),
    tests,
    pagination: { page, limit, total: count.total, pages: Math.ceil(count.total / limit) }
  };
}

// ---------------------------------------------------------------------------
// The daily timer
// ---------------------------------------------------------------------------

async function tick(now = new Date()) {
  const cfg = await getSettings();
  if (!cfg.enabled) return null;
  const [h, m] = cfg.sendTime.split(':').map(Number);
  if (now < new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0)) return null;
  if (cfg.days === 'weekdays' && (now.getDay() === 0 || now.getDay() === 6)) return null;
  const [[done]] = await db.query('SELECT COUNT(*) AS n FROM digest_runs WHERE scheduled_for = ?', [timezone.today(now)]);
  if (done.n > 0) return null;
  const result = await runDigest({ kind: 'schedule', now });
  if (!result.skipped) console.log(`Daily digest: ${result.sent} sent, ${result.failed} failed, ${result.recipients} recipients`);
  return result;
}

function startDigestScheduler() {
  const run = () => tick().catch((error) => console.error('Daily digest failed:', error.message));
  setTimeout(run, 30 * 1000).unref();
  setInterval(run, 60 * 1000).unref();
}

module.exports = {
  DEFAULT_TEMPLATES, VARIABLES, TIME_PATTERN, EMAIL_PATTERN,
  unknownPlaceholders, getTemplate, collect, renderFor, smsLength, channelStatus,
  listRecipients, resolveRecipient, deliver, sendCustom, scopeNameFor, escapeHtml,
  getSettings, validateSettings, saveSettings, nextRun, runDigest, history, tick, startDigestScheduler
};
