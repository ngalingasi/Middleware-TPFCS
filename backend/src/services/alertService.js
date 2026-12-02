// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Alerts: notices a problem, tells the chosen people once, reminds, and says when it is over
// └──────────────────────────────────────────────────────────────────────────┘

const db = require('../config/database');
const settings = require('./settingsService');
const certificates = require('./certificateService');
const automation = require('./automationService');
const digest = require('./digestService');

const HOUR = 3600000;
// a critical alert is repeated this often while it lasts; a warning once a day
const REMIND = { critical: 6 * HOUR, warning: 24 * HOUR };

const fmtDay = (v) => {
  const d = v instanceof Date ? v : new Date(v);
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return `${String(d.getDate()).padStart(2, '0')} ${m} ${d.getFullYear()}`;
};

// every problem that exists right now, with a stable key so the same problem is the same alert
async function conditions(cfg) {
  const found = [];
  const al = cfg.alerts;

  if (al.gepg) {
    const [[out]] = await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(ok), 0) AS ok FROM message_logs WHERE direction = 'GEPG_OUT' AND created_at >= NOW() - INTERVAL 30 MINUTE");
    if (Number(out.n) >= 3 && Number(out.ok) === 0) {
      const [[last]] = await db.query("SELECT error FROM message_logs WHERE direction = 'GEPG_OUT' AND ok = 0 ORDER BY id DESC LIMIT 1");
      found.push({ key: 'gepg-unreachable', severity: 'critical', title: 'GePG is not answering', detail: `${out.n} requests to GePG in the last 30 minutes all failed. Last error: ${(last && last.error) || 'unknown'}.` });
    }
    const [[refused]] = await db.query("SELECT COUNT(*) AS n FROM message_logs WHERE direction = 'GEPG_IN' AND ack_code IN ('7303', '7304') AND created_at >= NOW() - INTERVAL 60 MINUTE");
    if (Number(refused.n) >= 3) {
      found.push({ key: 'gepg-refused', severity: 'warning', title: 'The bridge is refusing GePG\'s messages', detail: `${refused.n} messages from GePG in the last hour were refused because their signature could not be checked. Check GePG's public certificate in Settings.` });
    }
  }

  if (al.events) {
    const [[dead]] = await db.query("SELECT COUNT(*) AS n FROM outbound_events WHERE delivery_status = 'DEAD'");
    if (Number(dead.n) > 0) {
      found.push({ key: 'events-dead', severity: 'warning', title: `${dead.n} event${Number(dead.n) === 1 ? '' : 's'} could not be delivered to billing systems`, detail: 'The retry time ran out. Open the Outbox and replay them once the billing system is reachable.' });
    }
    const [stuck] = await db.query(
      `SELECT s.code, COUNT(*) AS n FROM outbound_events e JOIN billing_systems s ON s.id = e.billing_system_id
       WHERE e.delivery_status = 'PENDING' AND e.attempts >= 3 AND e.created_at < NOW() - INTERVAL 2 HOUR GROUP BY s.code`
    );
    for (const r of stuck) {
      found.push({ key: `events-stuck:${r.code}`, severity: 'critical', title: `${r.code} is not receiving its events`, detail: `${r.n} event${Number(r.n) === 1 ? ' has' : 's have'} been failing to reach ${r.code} for over 2 hours. The bridge keeps retrying.` });
    }
  }

  if (al.recon) {
    const p = await automation.plan();
    if (p.action === 'gave-up') {
      found.push({ key: `recon-failed:${p.date}`, severity: 'critical', title: `Reconciliation for ${fmtDay(p.date)} did not complete`, detail: `The bridge asked GePG ${p.tries} times today without getting the result. Check the Reconciliation page, and ask GePG if it keeps failing.` });
    }
    const [diffs] = await db.query(
      `SELECT reconciliation_request_id AS id, transaction_date AS day, differences FROM reconciliation_requests r
       WHERE status = 'COMPLETED' AND differences > 0 AND created_at >= NOW() - INTERVAL 7 DAY
         AND created_at = (SELECT MAX(created_at) FROM reconciliation_requests x WHERE x.transaction_date = r.transaction_date AND x.status = 'COMPLETED')`
    );
    for (const d of diffs) {
      found.push({ key: `recon-diff:${d.id}`, severity: 'warning', title: `Reconciliation of ${fmtDay(d.day)} found ${d.differences} difference${Number(d.differences) === 1 ? '' : 's'}`, detail: 'GePG\'s list and the bridge\'s payments do not agree. Open Reports, Reconciliation differences, for that day.' });
    }
  }

  // GePG's UAT test key is expired on purpose, so only a live installation is warned
  if (al.cert && settings.get('gepg_environment') === 'PRODUCTION') {
    const cert = certificates.uploaded('signing');
    if (cert && cert.validTo) {
      const days = Math.floor((new Date(cert.validTo) - Date.now()) / (24 * HOUR));
      if (days < 0) found.push({ key: 'cert-expired', severity: 'critical', title: 'The signing certificate has expired', detail: `It expired on ${fmtDay(cert.validTo)}. GePG will refuse every request until a new certificate is installed here and at GePG.` });
      else if (days <= al.certDays) found.push({ key: 'cert-expiring', severity: days <= 7 ? 'critical' : 'warning', title: `The signing certificate expires in ${days} day${days === 1 ? '' : 's'}`, detail: `It is valid until ${fmtDay(cert.validTo)}. Get a new one, install it in Settings and send its public part to GePG before then.` });
    }
  }
  return found;
}

function message(alert, kind) {
  const label = kind === 'resolved' ? 'RESOLVED' : alert.severity === 'critical' ? 'ALERT' : 'WARNING';
  const subject = `[GePG Bridge] ${label}: ${alert.title}`;
  const color = kind === 'resolved' ? '#047857' : alert.severity === 'critical' ? '#b91c1c' : '#b45309';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#1f2937">
<div style="background:${color};color:#fff;padding:12px 18px;border-radius:8px 8px 0 0;font-weight:bold">${label}</div>
<div style="border:1px solid #e5e7eb;border-top:0;padding:18px;border-radius:0 0 8px 8px;font-size:14px;line-height:1.5">
<p style="font-size:16px;margin:0 0 8px"><strong>${digest.escapeHtml(alert.title)}</strong></p>
<p style="margin:0 0 12px">${digest.escapeHtml(kind === 'resolved' ? 'This has cleared by itself.' : alert.detail || '')}</p>
<p style="color:#6b7280;font-size:12px;margin:0">Details are on the Health page of the GePG Bridge dashboard.</p></div></div>`;
  // an SMS costs credit, so only a critical alert is texted
  const smsText = alert.severity === 'critical' && kind !== 'resolved' ? `GePG Bridge ${label}: ${alert.title}`.slice(0, 150) : null;
  return { subject, html, smsText };
}

async function notify(alert, kind) {
  const recipients = (await digest.listRecipients()).filter((r) => r.active && r.sendAlerts);
  const content = message(alert, kind);
  let sent = 0;
  for (const r of recipients) {
    const results = await digest.sendCustom(r, content);
    sent += results.filter((x) => x.status === 'SENT').length;
  }
  return { recipients: recipients.length, sent };
}

// Compares what is wrong now with what is already open: opens new alerts, reminds, resolves cleared ones.
async function evaluate({ now = new Date() } = {}) {
  const cfg = await automation.getSettings();
  const wanted = await conditions(cfg);
  const keys = new Set(wanted.map((w) => w.key));
  const [open] = await db.query("SELECT * FROM alerts WHERE status IN ('open', 'dismissed')");
  const byKey = new Map(open.map((a) => [a.alert_key, a]));
  const done = { opened: [], resolved: [], reminded: [] };

  for (const w of wanted) {
    const existing = byKey.get(w.key);
    if (!existing) {
      const [res] = await db.query('INSERT INTO alerts (alert_key, severity, title, detail) VALUES (?, ?, ?, ?)', [w.key, w.severity, w.title, w.detail]);
      const alert = { id: res.insertId, alert_key: w.key, ...w };
      done.opened.push(alert);
      if (cfg.alerts.enabled) {
        await notify(alert, 'opened');
        await db.query('UPDATE alerts SET last_notified_at = ?, notify_count = 1 WHERE id = ?', [now, res.insertId]);
      }
    } else if (existing.status === 'open') {
      await db.query('UPDATE alerts SET detail = ?, severity = ?, title = ? WHERE id = ?', [w.detail, w.severity, w.title, existing.id]);
      const last = existing.last_notified_at ? new Date(existing.last_notified_at).getTime() : 0;
      if (cfg.alerts.enabled && now.getTime() - last >= REMIND[w.severity]) {
        await notify({ ...existing, ...w }, 'reminder');
        await db.query('UPDATE alerts SET last_notified_at = ?, notify_count = notify_count + 1 WHERE id = ?', [now, existing.id]);
        done.reminded.push(existing);
      }
    }
  }

  for (const a of open) {
    if (keys.has(a.alert_key)) continue;
    await db.query("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?", [now, a.id]);
    done.resolved.push(a);
    if (cfg.alerts.enabled && a.status === 'open' && a.notify_count > 0) await notify(a, 'resolved');
  }
  return done;
}

async function active() {
  const [rows] = await db.query("SELECT id, alert_key, severity, title, detail, status, opened_at, last_notified_at, notify_count FROM alerts WHERE status = 'open' ORDER BY FIELD(severity, 'critical', 'warning'), opened_at DESC");
  return rows;
}

// staff acknowledge an alert: it stays quiet until the cause goes away and comes back
async function dismiss(id) {
  const [res] = await db.query("UPDATE alerts SET status = 'dismissed' WHERE id = ? AND status = 'open'", [id]);
  return res.affectedRows > 0;
}

function startAlerts() {
  const run = () => evaluate().catch((error) => console.error('Alert check failed:', error.message));
  setTimeout(run, 90 * 1000).unref();
  setInterval(run, 5 * 60 * 1000).unref();
}

module.exports = { conditions, evaluate, active, dismiss, startAlerts, message };
