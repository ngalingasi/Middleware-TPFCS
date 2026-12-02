// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest controller: recipients, templates, schedule, preview, test and history
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const phone = require('../utils/phone');
const digest = require('../services/digestService');

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const actorName = (req) => (req.user && (req.user.username || req.user.full_name)) || null;

async function overview(req, res) {
  try {
    const cfg = await digest.getSettings();
    const [[last]] = await db.query('SELECT * FROM digest_runs ORDER BY id DESC LIMIT 1');
    const recipients = await digest.listRecipients();
    const next = digest.nextRun(cfg);
    res.json({
      success: true,
      data: {
        settings: cfg,
        nextRun: next ? next.toISOString() : null,
        lastRun: last || null,
        channels: digest.channelStatus(),
        recipientCount: recipients.filter((r) => r.active).length
      }
    });
  } catch (error) {
    console.error('Digest overview error:', error);
    fail(res, 500, error.message);
  }
}

async function saveSettings(req, res) {
  try {
    const problem = digest.validateSettings(req.body);
    if (problem) return fail(res, 400, problem);
    res.json({ success: true, message: 'Schedule saved', data: await digest.saveSettings(req.body, actorName(req)) });
  } catch (error) {
    console.error('Save digest settings error:', error);
    fail(res, 500, error.message);
  }
}

// ---- recipients ----------------------------------------------------------------------------------------------

// checks a recipient body; returns { error } or the columns to store
async function checkRecipient(body, existing = null) {
  const sendEmail = body.sendEmail !== undefined ? !!body.sendEmail : existing ? !!existing.send_email : true;
  const sendSms = body.sendSms !== undefined ? !!body.sendSms : existing ? !!existing.send_sms : false;
  const sendAlerts = body.sendAlerts !== undefined ? !!body.sendAlerts : existing ? !!existing.send_alerts : false;
  if (!sendEmail && !sendSms) return { error: 'Choose email, SMS or both' };

  let billingSystemId = body.billingSystemId !== undefined ? body.billingSystemId : existing ? existing.billing_system_id : null;
  billingSystemId = billingSystemId === '' || billingSystemId === undefined ? null : billingSystemId;
  if (billingSystemId !== null) {
    const [[system]] = await db.query('SELECT id FROM billing_systems WHERE id = ?', [Number(billingSystemId)]);
    if (!system) return { error: 'That billing system does not exist' };
    billingSystemId = Number(billingSystemId);
  }

  const userId = existing ? existing.user_id : body.userId ? Number(body.userId) : null;
  if (userId) {
    const [[user]] = await db.query('SELECT id, full_name, email, mobile FROM users WHERE id = ?', [userId]);
    if (!user) return { error: 'That user does not exist' };
    if (sendEmail && !digest.EMAIL_PATTERN.test(user.email || '')) return { error: `${user.full_name} has no valid email address` };
    if (sendSms && !phone.normalize(user.mobile)) return { error: `${user.full_name} has no mobile number yet. Add it on the Users page first.` };
    return { values: { userId, name: null, email: null, mobile: null, sendEmail, sendSms, sendAlerts, billingSystemId } };
  }

  const name = String(body.name !== undefined ? body.name : existing ? existing.name : '').trim();
  const email = String(body.email !== undefined ? body.email : existing ? existing.email : '').trim();
  const mobile = body.mobile !== undefined ? body.mobile : existing ? existing.mobile : '';
  if (!name) return { error: 'The name is required' };
  if (sendEmail && !digest.EMAIL_PATTERN.test(email)) return { error: 'Enter a valid email address' };
  const normalized = mobile ? phone.normalize(mobile) : null;
  if (mobile && !normalized) return { error: 'The mobile must be a Tanzanian number, e.g. 0712345678 or 255712345678' };
  if (sendSms && !normalized) return { error: 'Enter the mobile number for SMS' };
  return { values: { userId: null, name: name.slice(0, 100), email: email || null, mobile: normalized, sendEmail, sendSms, sendAlerts, billingSystemId } };
}

async function listRecipients(req, res) {
  try {
    res.json({ success: true, data: await digest.listRecipients() });
  } catch (error) {
    console.error('List digest recipients error:', error);
    fail(res, 500, error.message);
  }
}

async function addRecipient(req, res) {
  try {
    if (req.body.userId) {
      const [[dup]] = await db.query('SELECT COUNT(*) AS n FROM digest_recipients WHERE user_id = ?', [Number(req.body.userId)]);
      if (dup.n > 0) return fail(res, 409, 'That user is already a recipient');
    }
    const checked = await checkRecipient(req.body);
    if (checked.error) return fail(res, 400, checked.error);
    const v = checked.values;
    const [result] = await db.query(
      'INSERT INTO digest_recipients (user_id, name, email, mobile, send_email, send_sms, send_alerts, billing_system_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [v.userId, v.name, v.email, v.mobile, v.sendEmail ? 1 : 0, v.sendSms ? 1 : 0, v.sendAlerts ? 1 : 0, v.billingSystemId, actorName(req)]
    );
    res.status(201).json({ success: true, message: 'Recipient added', data: { id: result.insertId } });
  } catch (error) {
    console.error('Add digest recipient error:', error);
    fail(res, 500, error.message);
  }
}

async function updateRecipient(req, res) {
  try {
    const [[existing]] = await db.query('SELECT * FROM digest_recipients WHERE id = ?', [req.params.id]);
    if (!existing) return fail(res, 404, 'Recipient not found');
    const checked = await checkRecipient(req.body, existing);
    if (checked.error) return fail(res, 400, checked.error);
    const v = checked.values;
    const active = req.body.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
    await db.query(
      'UPDATE digest_recipients SET name = ?, email = ?, mobile = ?, send_email = ?, send_sms = ?, send_alerts = ?, billing_system_id = ?, active = ? WHERE id = ?',
      [v.name, v.email, v.mobile, v.sendEmail ? 1 : 0, v.sendSms ? 1 : 0, v.sendAlerts ? 1 : 0, v.billingSystemId, active, existing.id]
    );
    res.json({ success: true, message: 'Recipient saved' });
  } catch (error) {
    console.error('Update digest recipient error:', error);
    fail(res, 500, error.message);
  }
}

async function removeRecipient(req, res) {
  try {
    const [result] = await db.query('DELETE FROM digest_recipients WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return fail(res, 404, 'Recipient not found');
    res.json({ success: true, message: 'Recipient removed' });
  } catch (error) {
    console.error('Remove digest recipient error:', error);
    fail(res, 500, error.message);
  }
}

// ---- templates -----------------------------------------------------------------------------------------------

async function getTemplates(req, res) {
  try {
    res.json({
      success: true,
      data: {
        email: { ...(await digest.getTemplate('email')), default: digest.DEFAULT_TEMPLATES.email },
        sms: { ...(await digest.getTemplate('sms')), default: digest.DEFAULT_TEMPLATES.sms },
        variables: digest.VARIABLES
      }
    });
  } catch (error) {
    console.error('Get digest templates error:', error);
    fail(res, 500, error.message);
  }
}

function checkTemplate(channel, input) {
  const body = String(input.body || '');
  const subject = String(input.subject || '').trim();
  if (!['email', 'sms'].includes(channel)) return 'Unknown template';
  if (!body.trim()) return 'The message cannot be empty';
  if (channel === 'email' && !subject) return 'The subject cannot be empty';
  if (body.length > (channel === 'sms' ? 640 : 8000)) return channel === 'sms' ? 'An SMS template can be at most 640 characters' : 'The email text is too long';
  if (subject.length > 200) return 'The subject can be at most 200 characters';
  const unknown = [...digest.unknownPlaceholders(body), ...(channel === 'email' ? digest.unknownPlaceholders(subject) : [])];
  if (unknown.length) return `Unknown placeholder${unknown.length > 1 ? 's' : ''}: ${[...new Set(unknown)].map((u) => `{{${u}}}`).join(', ')}`;
  return null;
}

async function saveTemplate(req, res) {
  try {
    const channel = req.params.channel;
    const problem = checkTemplate(channel, req.body);
    if (problem) return fail(res, 400, problem);
    await db.query(
      'INSERT INTO digest_templates (channel, subject, body, updated_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE subject = VALUES(subject), body = VALUES(body), updated_by = VALUES(updated_by)',
      [channel, channel === 'email' ? String(req.body.subject).trim() : null, String(req.body.body), actorName(req)]
    );
    res.json({ success: true, message: 'Template saved', data: await digest.getTemplate(channel) });
  } catch (error) {
    console.error('Save digest template error:', error);
    fail(res, 500, error.message);
  }
}

async function resetTemplate(req, res) {
  try {
    if (!['email', 'sms'].includes(req.params.channel)) return fail(res, 400, 'Unknown template');
    await db.query('DELETE FROM digest_templates WHERE channel = ?', [req.params.channel]);
    res.json({ success: true, message: 'Back to the default template', data: await digest.getTemplate(req.params.channel) });
  } catch (error) {
    console.error('Reset digest template error:', error);
    fail(res, 500, error.message);
  }
}

// what a template looks like with today's real numbers, for the person editing it (or for a chosen recipient)
async function preview(req, res) {
  try {
    const channel = req.body.channel;
    const problem = checkTemplate(channel, req.body);
    // an unfinished template can still be previewed; only the unknown placeholders are reported
    const unknown = [...digest.unknownPlaceholders(req.body.body), ...(channel === 'email' ? digest.unknownPlaceholders(req.body.subject) : [])];
    if (!['email', 'sms'].includes(channel)) return fail(res, 400, problem);

    let name = (req.user && req.user.full_name) || actorName(req) || 'Recipient';
    let systemId = null;
    if (req.body.recipientId) {
      const [[row]] = await db.query('SELECT * FROM digest_recipients WHERE id = ?', [req.body.recipientId]);
      if (row) {
        const r = await digest.resolveRecipient(row);
        name = r.name || name;
        systemId = r.billingSystemId;
      }
    } else if (req.body.billingSystemId) {
      systemId = Number(req.body.billingSystemId) || null;
    }
    const stats = await digest.collect(new Date(), systemId);
    const override = { subject: String(req.body.subject || ''), body: String(req.body.body || '') };
    const rendered = await digest.renderFor(channel, stats, { name, scopeName: await digest.scopeNameFor(systemId) }, new Date(), override);
    res.json({ success: true, data: { ...rendered, unknown, name } });
  } catch (error) {
    console.error('Digest preview error:', error);
    fail(res, 500, error.message);
  }
}

// ---- sending -------------------------------------------------------------------------------------------------

async function sendTest(req, res) {
  try {
    const [[row]] = await db.query('SELECT * FROM digest_recipients WHERE id = ?', [req.params.id]);
    if (!row) return fail(res, 404, 'Recipient not found');
    const recipient = await digest.resolveRecipient(row);
    const stats = await digest.collect(new Date(), recipient.billingSystemId);
    const results = await digest.deliver(recipient, stats, { runId: null, retryDelayMs: 2000 });
    const ok = results.length > 0 && results.every((r) => r.status === 'SENT');
    res.status(ok ? 200 : 422).json({
      success: ok,
      message: ok ? 'Test sent' : (results.find((r) => r.status !== 'SENT') || {}).error || 'Nothing was sent',
      data: results
    });
  } catch (error) {
    console.error('Digest test error:', error);
    fail(res, 500, error.message);
  }
}

async function runNow(req, res) {
  try {
    const result = await digest.runDigest({ kind: 'manual', actor: actorName(req), retryDelayMs: 2000 });
    res.json({ success: true, message: `${result.sent} sent, ${result.failed} failed`, data: result });
  } catch (error) {
    console.error('Digest run error:', error);
    fail(res, 500, error.message);
  }
}

async function history(req, res) {
  try {
    res.json({ success: true, data: await digest.history({ page: parseInt(req.query.page) || 1, limit: Math.min(parseInt(req.query.limit) || 20, 100) }) });
  } catch (error) {
    console.error('Digest history error:', error);
    fail(res, 500, error.message);
  }
}

module.exports = {
  overview, saveSettings, listRecipients, addRecipient, updateRecipient, removeRecipient,
  getTemplates, saveTemplate, resetTemplate, preview, sendTest, runNow, history
};
