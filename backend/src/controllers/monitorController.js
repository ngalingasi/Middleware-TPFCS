// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Monitor controller: health page, alerts, and the automation settings
// └──────────────────────────────────────────────────────────────────────────┘

const health = require('../services/healthService');
const alerts = require('../services/alertService');
const automation = require('../services/automationService');
const reconciliationService = require('../services/reconciliationService');

const fail = (res, error, status = 500) => {
  if (status >= 500) console.error('Monitor error:', error);
  res.status(status).json({ success: false, message: error.message || String(error) });
};
const actorName = (req) => (req.user && (req.user.username || req.user.full_name)) || null;

async function overview(req, res) {
  try {
    res.json({ success: true, data: await health.overview({ hours: req.query.hours }) });
  } catch (error) {
    fail(res, error);
  }
}

async function checkNow(req, res) {
  try {
    const done = await alerts.evaluate();
    res.json({ success: true, message: `${done.opened.length} opened, ${done.resolved.length} cleared`, data: { opened: done.opened.length, resolved: done.resolved.length } });
  } catch (error) {
    fail(res, error);
  }
}

async function dismissAlert(req, res) {
  try {
    const ok = await alerts.dismiss(Number(req.params.id));
    if (!ok) return fail(res, new Error('That alert is not open'), 404);
    res.json({ success: true, message: 'Alert dismissed. It stays quiet until the problem goes away and comes back.' });
  } catch (error) {
    fail(res, error);
  }
}

async function getAutomation(req, res) {
  try {
    res.json({ success: true, data: await automation.status() });
  } catch (error) {
    fail(res, error);
  }
}

async function saveAutomation(req, res) {
  try {
    const problem = automation.validate(req.body);
    if (problem) return fail(res, new Error(problem), 400);
    await automation.saveSettings(req.body, actorName(req));
    res.json({ success: true, message: 'Saved', data: await automation.status() });
  } catch (error) {
    fail(res, error);
  }
}

// ask GePG for yesterday's reconciliation right now, as the automatic job would
async function reconcileNow(req, res) {
  try {
    const p = await automation.plan();
    const problem = reconciliationService.validateDate(p.date);
    if (problem) return fail(res, new Error(problem.message), 400);
    const result = await reconciliationService.request(p.date, { auto: true });
    if (!result.ok) return res.status(422).json({ success: false, code: result.code, message: result.message });
    res.json({ success: true, message: `Asked GePG for ${p.date}; the result arrives a moment later` });
  } catch (error) {
    fail(res, error);
  }
}

module.exports = { overview, checkNow, dismissAlert, getAutomation, saveAutomation, reconcileNow };
