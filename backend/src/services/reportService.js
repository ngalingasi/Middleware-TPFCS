// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Reports: collections, unpaid bills, reconciliation differences, statements and lists
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const timezone = require('../utils/timezone');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;
const MAX_ROWS = 20000;
// bill ids are text in several tables whose collations can differ (MySQL 8), so they are always compared explicitly
const BILL_ON = 'b.bill_id COLLATE utf8mb4_general_ci = p.bill_id COLLATE utf8mb4_general_ci';

const GROUPS = {
  day: 'Day',
  gfs: 'GFS code (revenue source)',
  psp: 'Bank / mobile network (PSP)',
  channel: 'Payment channel',
  system: 'Billing system',
  user: 'Bill created by',
  origin: 'Where the bill came from'
};

const CATALOG = [
  {
    id: 'collections', title: 'Collections', description: 'Money received, grouped by day, revenue code, bank, channel, billing system or who created the bill.',
    filters: ['range', 'groupBy', 'system']
  },
  {
    id: 'unpaid', title: 'Unpaid bills', description: 'Every bill still waiting for payment, how old it is and how much is left.',
    filters: ['system']
  },
  {
    id: 'ageing', title: 'Unpaid bills by age', description: 'What is owed, in age groups: up to a week, up to a month, up to two months and older.',
    filters: ['system']
  },
  {
    id: 'variance', title: 'Reconciliation differences', description: 'GePG\'s list of a day\'s payments against ours: payments we only learned of from reconciliation, payments GePG does not list, and amounts that differ.',
    filters: ['date']
  },
  {
    id: 'statement', title: 'Billing system statement', description: 'Every payment received for one billing system in a period, with a total. Give it to that system\'s finance team.',
    filters: ['range', 'system']
  },
  { id: 'payments', title: 'Payments list', description: 'Every payment in the period, one row each.', filters: ['range', 'system'] },
  { id: 'bills', title: 'Bills list', description: 'Every bill created in the period, one row each.', filters: ['range', 'system', 'status'] }
];

const money = (n) => Number(n || 0);
const fmtDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`; };
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return timezone.today(new Date(y, m - 1, d + n)); };

function problem(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

// from/to default to the last 30 days; both are plain dates, inclusive
function period(params) {
  const to = params.to || timezone.today();
  const from = params.from || addDays(to, -29);
  if (!DATE.test(from) || !DATE.test(to)) throw problem('Dates must look like 2026-12-01');
  if (from > to) throw problem('The start date is after the end date');
  const days = (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000 + 1;
  if (days > MAX_DAYS) throw problem(`Choose at most ${MAX_DAYS} days at a time`);
  return { from, to, start: `${from} 00:00:00`, end: `${addDays(to, 1)} 00:00:00` };
}

async function systemOf(params) {
  const id = Number(params.systemId);
  if (!id) return null;
  const [[s]] = await db.query('SELECT id, code, name FROM billing_systems WHERE id = ?', [id]);
  if (!s) throw problem('That billing system does not exist');
  return s;
}

const scopeText = (system) => (system ? `${system.code} - ${system.name}` : 'All billing systems');
const rangeText = (p) => `${fmtDay(p.from)} to ${fmtDay(p.to)}`;

// a total row only makes sense when every row is in the same currency
function withTotals(report, sumKeys) {
  const currencies = new Set(report.rows.map((r) => r.currency).filter(Boolean));
  if (report.rows.length && currencies.size <= 1) {
    report.totals = {};
    for (const k of sumKeys) report.totals[k] = report.rows.reduce((a, r) => a + money(r[k]), 0);
  } else if (currencies.size > 1) {
    report.note = 'The amounts are in more than one currency, so there is no overall total.';
  }
  return report;
}

function base(id, title, subtitle, columns, rows) {
  return { id, title, subtitle, generatedAt: new Date(), columns, rows, totals: null, note: null };
}

// ---------------------------------------------------------------------------

async function collections(params) {
  const p = period(params);
  const system = await systemOf(params);
  const group = GROUPS[params.groupBy] ? params.groupBy : 'day';

  const label = {
    day: "DATE_FORMAT(p.transaction_datetime, '%Y-%m-%d')",
    gfs: 'bi.gfs_code',
    psp: "COALESCE(NULLIF(p.psp_name, ''), '(unknown)')",
    channel: "COALESCE(NULLIF(p.used_payment_channel, ''), '(unknown)')",
    system: "COALESCE(s.code, '(dashboard)')",
    user: "COALESCE(b.generated_by, '(unknown)')",
    origin: "COALESCE(b.origin, '(unknown)')"
  }[group];

  // a bill's payment is shared between its revenue codes in proportion to the item amounts
  const amount = group === 'gfs' ? 'SUM(p.paid_amount * bi.bill_item_amount / NULLIF(b.bill_amount, 0))' : 'SUM(p.paid_amount)';
  const count = group === 'gfs' ? 'COUNT(DISTINCT p.id)' : 'COUNT(*)';
  const items = group === 'gfs' ? 'JOIN bill_items bi ON bi.bill_id COLLATE utf8mb4_general_ci = p.bill_id COLLATE utf8mb4_general_ci' : '';
  const where = ['p.transaction_datetime >= ?', 'p.transaction_datetime < ?'];
  const args = [p.start, p.end];
  if (system) { where.push('b.billing_system_id = ?'); args.push(system.id); }

  const [rows] = await db.query(
    `SELECT ${label} AS grp, p.currency AS currency, ${count} AS payments, COALESCE(${amount}, 0) AS amount
     FROM payments p
     LEFT JOIN bills b ON ${BILL_ON}
     LEFT JOIN billing_systems s ON s.id = b.billing_system_id
     ${items}
     WHERE ${where.join(' AND ')}
     GROUP BY grp, p.currency
     ORDER BY ${group === 'day' ? 'grp ASC' : 'amount DESC'}
     LIMIT ${MAX_ROWS}`,
    args
  );

  const report = base('collections', `Collections by ${GROUPS[group].toLowerCase()}`, `${rangeText(p)} - ${scopeText(system)}`, [
    { key: 'grp', label: GROUPS[group], type: group === 'day' ? 'date' : 'text' },
    { key: 'currency', label: 'Currency', type: 'text' },
    { key: 'payments', label: 'Payments', type: 'int' },
    { key: 'amount', label: 'Amount', type: 'money' }
  ], rows.map((r) => ({ grp: r.grp, currency: r.currency || 'TZS', payments: Number(r.payments), amount: money(r.amount) })));
  if (group === 'gfs') report.note = 'A payment is shared between a bill\'s revenue codes in proportion to the item amounts.';
  report.chart = { type: group === 'day' ? 'bar' : 'bar', labelKey: 'grp', valueKey: 'amount' };
  return withTotals(report, ['payments', 'amount']);
}

// open bills: waiting for GePG or for payment
const OPEN = `SELECT b.bill_id, b.external_ref, b.payment_control_number, b.payer_name, b.currency, b.bill_amount, b.status, b.created_at, b.bill_expiry_date,
    COALESCE(s.code, '') AS system_code, COALESCE(pp.paid, 0) AS paid,
    DATEDIFF(CURDATE(), DATE(b.created_at)) AS age_days
  FROM bills b
  LEFT JOIN billing_systems s ON s.id = b.billing_system_id
  LEFT JOIN (SELECT bill_id COLLATE utf8mb4_general_ci AS bill_id, SUM(paid_amount) AS paid FROM payments GROUP BY bill_id) pp ON pp.bill_id = b.bill_id COLLATE utf8mb4_general_ci
  WHERE b.status IN ('PENDING', 'APPROVED')`;

async function openBills(system) {
  const [rows] = await db.query(`${OPEN}${system ? ' AND b.billing_system_id = ?' : ''} ORDER BY b.created_at ASC LIMIT ${MAX_ROWS}`, system ? [system.id] : []);
  return rows.map((r) => ({ ...r, outstanding: Math.max(money(r.bill_amount) - money(r.paid), 0) }));
}

async function unpaid(params) {
  const system = await systemOf(params);
  const rows = await openBills(system);
  const report = base('unpaid', 'Unpaid bills', `${scopeText(system)} - as of ${fmtDay(timezone.today())}`, [
    { key: 'ref', label: 'Invoice / Bill ID', type: 'text' },
    { key: 'system', label: 'Billing system', type: 'text' },
    { key: 'payer', label: 'Payer', type: 'text' },
    { key: 'control', label: 'Control number', type: 'text' },
    { key: 'created', label: 'Created', type: 'date' },
    { key: 'expiry', label: 'Expires', type: 'date' },
    { key: 'age', label: 'Days open', type: 'int' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'currency', label: 'Currency', type: 'text' },
    { key: 'amount', label: 'Billed', type: 'money' },
    { key: 'paid', label: 'Paid', type: 'money' },
    { key: 'outstanding', label: 'Outstanding', type: 'money' }
  ], rows.map((r) => ({
    ref: r.external_ref || r.bill_id, system: r.system_code || '(dashboard)', payer: r.payer_name, control: r.payment_control_number || '',
    created: r.created_at, expiry: r.bill_expiry_date, age: Number(r.age_days), status: r.status, currency: r.currency,
    amount: money(r.bill_amount), paid: money(r.paid), outstanding: r.outstanding
  })));
  return withTotals(report, ['amount', 'paid', 'outstanding']);
}

const BUCKETS = [
  ['Up to 7 days', 0, 7], ['8 to 30 days', 8, 30], ['31 to 60 days', 31, 60], ['Over 60 days', 61, Infinity]
];

async function ageing(params) {
  const system = await systemOf(params);
  const open = await openBills(system);
  const rows = [];
  const currencies = [...new Set(open.map((r) => r.currency))].sort();
  for (const ccy of currencies.length ? currencies : ['TZS']) {
    for (const [name, lo, hi] of BUCKETS) {
      const inBucket = open.filter((r) => r.currency === ccy && Number(r.age_days) >= lo && Number(r.age_days) <= hi);
      rows.push({ bucket: name, currency: ccy, bills: inBucket.length, outstanding: inBucket.reduce((a, r) => a + r.outstanding, 0) });
    }
  }
  const report = base('ageing', 'Unpaid bills by age', `${scopeText(system)} - as of ${fmtDay(timezone.today())}`, [
    { key: 'bucket', label: 'Age of the bill', type: 'text' },
    { key: 'currency', label: 'Currency', type: 'text' },
    { key: 'bills', label: 'Bills', type: 'int' },
    { key: 'outstanding', label: 'Outstanding', type: 'money' }
  ], rows);
  report.chart = { type: 'bar', labelKey: 'bucket', valueKey: 'outstanding' };
  return withTotals(report, ['bills', 'outstanding']);
}

// ---------------------------------------------------------------------------
// Reconciliation differences: GePG's list of a day against our payments
// ---------------------------------------------------------------------------

async function latestCompleted(date) {
  const [[row]] = await db.query(
    "SELECT reconciliation_request_id, transaction_date, created_at FROM reconciliation_requests WHERE status = 'COMPLETED' AND transaction_date = ? ORDER BY created_at DESC LIMIT 1",
    [date]
  );
  return row || null;
}

// the differences for one completed reconciliation request
async function differences(requestId, date) {
  const rid = 'COLLATE utf8mb4_general_ci';
  const [recovered] = await db.query(
    `SELECT 'recovered' AS kind, rt.psp_transaction_id AS trx, rt.sp_bill_id AS bill, rt.bill_control_number AS control, NULL AS ours, rt.paid_amount AS gepg, rt.psp_name AS psp, rt.transaction_datetime AS at
     FROM reconciliation_transactions rt
     JOIN payments p ON p.transaction_id ${rid} = rt.psp_transaction_id ${rid}
     JOIN reconciliation_requests rr ON rr.reconciliation_request_id ${rid} = rt.reconciliation_request_id ${rid}
     WHERE rt.reconciliation_request_id = ? AND p.created_at >= rr.created_at`,
    [requestId]
  );
  const [missing] = await db.query(
    `SELECT 'missing' AS kind, rt.psp_transaction_id AS trx, rt.sp_bill_id AS bill, rt.bill_control_number AS control, NULL AS ours, rt.paid_amount AS gepg, rt.psp_name AS psp, rt.transaction_datetime AS at
     FROM reconciliation_transactions rt
     LEFT JOIN payments p ON p.transaction_id ${rid} = rt.psp_transaction_id ${rid}
     WHERE rt.reconciliation_request_id = ? AND p.id IS NULL`,
    [requestId]
  );
  const [extra] = await db.query(
    `SELECT 'extra' AS kind, p.transaction_id AS trx, p.bill_id AS bill, p.payment_control_number AS control, p.paid_amount AS ours, NULL AS gepg, p.psp_name AS psp, p.transaction_datetime AS at
     FROM payments p
     WHERE DATE(p.transaction_datetime) = ?
       AND p.transaction_id ${rid} NOT IN (SELECT psp_transaction_id ${rid} FROM reconciliation_transactions WHERE reconciliation_request_id = ?)`,
    [date, requestId]
  );
  const [amount] = await db.query(
    `SELECT 'amount' AS kind, rt.psp_transaction_id AS trx, rt.sp_bill_id AS bill, rt.bill_control_number AS control, p.paid_amount AS ours, rt.paid_amount AS gepg, rt.psp_name AS psp, rt.transaction_datetime AS at
     FROM reconciliation_transactions rt
     JOIN payments p ON p.transaction_id ${rid} = rt.psp_transaction_id ${rid}
     WHERE rt.reconciliation_request_id = ? AND ABS(p.paid_amount - rt.paid_amount) > 0.005`,
    [requestId]
  );
  return [...recovered, ...missing, ...extra, ...amount];
}

const KIND_TEXT = {
  recovered: 'We missed the notification (added from reconciliation)',
  missing: 'GePG lists it, we have no payment',
  extra: 'We have it, GePG does not list it',
  amount: 'The amounts differ'
};

// how many differences a completed request found (used by the Reconciliation page and the alerts)
async function differenceCount(requestId, date) {
  return (await differences(requestId, date)).length;
}

async function variance(params) {
  const date = params.date || params.from || addDays(timezone.today(), -1);
  if (!DATE.test(date)) throw problem('The date must look like 2026-12-01');
  const request = await latestCompleted(date);
  let rows = [];
  let subtitle = `${fmtDay(date)} - no completed reconciliation for this day yet`;
  if (request) {
    rows = (await differences(request.reconciliation_request_id, date)).map((r) => ({
      kind: KIND_TEXT[r.kind], trx: r.trx, bill: r.bill, control: r.control || '', psp: r.psp || '', at: r.at,
      ours: r.ours === null ? '' : money(r.ours), gepg: r.gepg === null ? '' : money(r.gepg)
    }));
    subtitle = `${fmtDay(date)} - request ${request.reconciliation_request_id} - ${rows.length === 0 ? 'no differences' : `${rows.length} difference${rows.length === 1 ? '' : 's'}`}`;
  }
  const report = base('variance', 'Reconciliation differences', subtitle, [
    { key: 'kind', label: 'Difference', type: 'text' },
    { key: 'trx', label: 'Transaction', type: 'text' },
    { key: 'bill', label: 'Bill', type: 'text' },
    { key: 'control', label: 'Control number', type: 'text' },
    { key: 'psp', label: 'PSP', type: 'text' },
    { key: 'at', label: 'Paid at', type: 'datetime' },
    { key: 'ours', label: 'Ours', type: 'money' },
    { key: 'gepg', label: 'GePG', type: 'money' }
  ], rows);
  report.note = request ? null : 'Request a reconciliation for this day first (Reconciliation page), then come back.';
  return report;
}

// ---------------------------------------------------------------------------

async function paymentRows(p, system, limit) {
  const where = ['p.transaction_datetime >= ?', 'p.transaction_datetime < ?'];
  const args = [p.start, p.end];
  if (system) { where.push('b.billing_system_id = ?'); args.push(system.id); }
  const [rows] = await db.query(
    `SELECT p.transaction_datetime AS at, COALESCE(b.external_ref, p.bill_id) AS bill, p.payment_control_number AS control, COALESCE(p.payer_name, b.payer_name) AS payer,
       p.paid_amount AS amount, p.currency, p.psp_name AS psp, p.used_payment_channel AS channel, p.pay_ref_id AS receipt, p.transaction_id AS trx, p.status, COALESCE(s.code, '') AS system_code
     FROM payments p
     LEFT JOIN bills b ON ${BILL_ON}
     LEFT JOIN billing_systems s ON s.id = b.billing_system_id
     WHERE ${where.join(' AND ')} ORDER BY p.transaction_datetime ASC LIMIT ${limit}`,
    args
  );
  return rows;
}

const PAYMENT_COLUMNS = [
  { key: 'at', label: 'Paid at', type: 'datetime' },
  { key: 'system', label: 'Billing system', type: 'text' },
  { key: 'bill', label: 'Invoice / Bill ID', type: 'text' },
  { key: 'control', label: 'Control number', type: 'text' },
  { key: 'payer', label: 'Payer', type: 'text' },
  { key: 'psp', label: 'PSP', type: 'text' },
  { key: 'channel', label: 'Channel', type: 'text' },
  { key: 'receipt', label: 'GePG receipt', type: 'text' },
  { key: 'trx', label: 'Transaction', type: 'text' },
  { key: 'currency', label: 'Currency', type: 'text' },
  { key: 'amount', label: 'Amount', type: 'money' }
];

const shapePayment = (r) => ({ ...r, system: r.system_code || '(dashboard)', amount: money(r.amount), payer: r.payer || '', psp: r.psp || '', channel: r.channel || '' });

async function statement(params) {
  const p = period(params);
  const system = await systemOf(params);
  if (!system) throw problem('Choose the billing system for the statement');
  const rows = (await paymentRows(p, system, MAX_ROWS)).map(shapePayment);
  const report = base('statement', `Statement for ${system.code}`, `${rangeText(p)} - ${system.name}`, PAYMENT_COLUMNS.filter((c) => c.key !== 'system'), rows);
  return withTotals(report, ['amount']);
}

async function payments(params) {
  const p = period(params);
  const system = await systemOf(params);
  const rows = (await paymentRows(p, system, MAX_ROWS)).map(shapePayment);
  return withTotals(base('payments', 'Payments', `${rangeText(p)} - ${scopeText(system)}`, PAYMENT_COLUMNS, rows), ['amount']);
}

async function bills(params) {
  const p = period(params);
  const system = await systemOf(params);
  const where = ['b.created_at >= ?', 'b.created_at < ?'];
  const args = [p.start, p.end];
  if (system) { where.push('b.billing_system_id = ?'); args.push(system.id); }
  if (['PENDING', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(params.status)) { where.push('b.status = ?'); args.push(params.status); }
  const [rows] = await db.query(
    `SELECT b.created_at, COALESCE(s.code, '') AS system_code, b.bill_id, b.external_ref, b.origin, b.payer_name, b.payment_control_number, b.status, b.currency, b.bill_amount, b.bill_expiry_date, b.generated_by
     FROM bills b LEFT JOIN billing_systems s ON s.id = b.billing_system_id
     WHERE ${where.join(' AND ')} ORDER BY b.created_at ASC LIMIT ${MAX_ROWS}`,
    args
  );
  const report = base('bills', 'Bills', `${rangeText(p)} - ${scopeText(system)}${params.status ? ` - ${params.status}` : ''}`, [
    { key: 'created', label: 'Created', type: 'datetime' },
    { key: 'system', label: 'Billing system', type: 'text' },
    { key: 'ref', label: 'Invoice / Bill ID', type: 'text' },
    { key: 'gepgId', label: 'GePG bill ID', type: 'text' },
    { key: 'origin', label: 'Origin', type: 'text' },
    { key: 'by', label: 'Created by', type: 'text' },
    { key: 'payer', label: 'Payer', type: 'text' },
    { key: 'control', label: 'Control number', type: 'text' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'expiry', label: 'Expires', type: 'date' },
    { key: 'currency', label: 'Currency', type: 'text' },
    { key: 'amount', label: 'Amount', type: 'money' }
  ], rows.map((r) => ({
    created: r.created_at, system: r.system_code || '(dashboard)', ref: r.external_ref || r.bill_id, gepgId: r.bill_id, origin: r.origin, by: r.generated_by || '',
    payer: r.payer_name, control: r.payment_control_number || '', status: r.status, expiry: r.bill_expiry_date, currency: r.currency, amount: money(r.bill_amount)
  })));
  return withTotals(report, ['amount']);
}

const RUNNERS = { collections, unpaid, ageing, variance, statement, payments, bills };

async function run(id, params = {}) {
  if (!RUNNERS[id]) throw Object.assign(new Error('Unknown report'), { status: 404 });
  return RUNNERS[id](params);
}

module.exports = { CATALOG, GROUPS, run, differences, differenceCount, latestCompleted, KIND_TEXT, openBills, period, addDays };
