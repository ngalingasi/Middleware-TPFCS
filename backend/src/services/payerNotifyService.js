// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Messages to payers: the control number by SMS once GePG approves a bill
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const phone = require('../utils/phone');
const settings = require('./settingsService');
const smsService = require('./smsService');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

const enabled = () => settings.get('payer_sms_enabled') === 'yes';

function dayOf(value) {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// the message for a bill, from the template saved in Settings
function render(bill, template = settings.get('payer_sms_template')) {
  const name = String(bill.payer_name || '').trim();
  const values = {
    payer_name: name,
    first_name: name.split(/\s+/)[0] || '',
    control_number: bill.payment_control_number || '',
    amount: `${bill.currency || 'TZS'} ${Number(bill.bill_amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
    expiry: dayOf(bill.bill_expiry_date),
    description: String(bill.bill_description || '').trim(),
    bill_ref: bill.external_ref || bill.bill_id,
    institution: settings.get('gepg_sp_name') || ''
  };
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, key) => values[key.toLowerCase()] ?? '').replace(/\s+/g, ' ').trim();
}

async function log(bill, status, { error = null, message = null, kind = 'auto', actor = null, masked = null } = {}) {
  await db.query(
    'INSERT INTO payer_messages (bill_id, channel, phone_masked, status, error, message, trigger_kind, created_by) VALUES (?, \'sms\', ?, ?, ?, ?, ?, ?)',
    [bill.bill_id, masked, status, error ? String(error).slice(0, 500) : null, message, kind, actor]
  );
  return { status, error };
}

async function sentToday() {
  const [[row]] = await db.query("SELECT COUNT(*) AS n FROM payer_messages WHERE status = 'SENT' AND created_at >= CURDATE()");
  return Number(row.n);
}

// Sends the control number of one bill. 'auto' (GePG just approved it) happens once per bill; 'manual' is the Send again button.
async function sendControlNumber(billId, { kind = 'auto', actor = null } = {}) {
  const [[bill]] = await db.query('SELECT * FROM bills WHERE bill_id = ?', [billId]);
  if (!bill) return { status: 'SKIPPED', error: 'Bill not found' };

  if (!enabled()) return kind === 'auto' ? { status: 'OFF' } : { status: 'SKIPPED', error: 'Messages to payers are switched off in Settings' };
  if (bill.status !== 'APPROVED' && bill.status !== 'PAID') return kind === 'auto' ? { status: 'OFF' } : { status: 'SKIPPED', error: 'The bill has no control number yet' };
  if (!bill.payment_control_number) return kind === 'auto' ? { status: 'OFF' } : { status: 'SKIPPED', error: 'The bill has no control number yet' };

  const number = phone.normalize(bill.payer_cell_num);
  if (!number) return log(bill, 'SKIPPED', { error: bill.payer_cell_num ? 'The payer phone number is not a valid Tanzanian mobile' : 'The bill has no payer phone number', kind, actor });
  const masked = phone.mask(number);

  const limit = Number(settings.get('payer_sms_daily_limit')) || 500;
  if (await sentToday() >= limit) return log(bill, 'SKIPPED', { error: `Today's limit of ${limit} payer SMS is used up`, kind, actor, masked });

  // an automatic send claims the bill first, so a repeated GePG callback cannot text the payer twice
  if (kind === 'auto') {
    const [claim] = await db.query('UPDATE bills SET payer_sms_sent_at = NOW() WHERE bill_id = ? AND payer_sms_sent_at IS NULL', [billId]);
    if (!claim.affectedRows) return { status: 'OFF' };
  }

  const message = render(bill);
  try {
    const outcome = await smsService.sendSmsBrandBox(message, number);
    if (!outcome.success) throw new Error((outcome.failed[0] && outcome.failed[0].error) || 'The SMS was not accepted');
    if (kind === 'manual') await db.query('UPDATE bills SET payer_sms_sent_at = NOW() WHERE bill_id = ?', [billId]);
    return log(bill, 'SENT', { message, kind, actor, masked });
  } catch (error) {
    if (kind === 'auto') await db.query('UPDATE bills SET payer_sms_sent_at = NULL WHERE bill_id = ?', [billId]);
    return log(bill, 'FAILED', { error: error.message, message, kind, actor, masked });
  }
}

async function messagesFor(billId, limit = 10) {
  const [rows] = await db.query('SELECT id, channel, phone_masked, status, error, message, trigger_kind, created_by, created_at FROM payer_messages WHERE bill_id = ? ORDER BY id DESC LIMIT ?', [billId, limit]);
  return rows;
}

// never lets a problem here reach GePG's callback
function afterApproval(billIds) {
  for (const id of billIds) {
    sendControlNumber(id).catch((error) => console.error(`Payer SMS for ${id} failed:`, error.message));
  }
}

module.exports = { enabled, render, sendControlNumber, messagesFor, afterApproval };
