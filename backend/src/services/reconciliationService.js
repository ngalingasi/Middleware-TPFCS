// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Asking GePG for a day's reconciliation: used by the Reconciliation page and the automatic job
// └──────────────────────────────────────────────────────────────────────────┘

const ReconciliationRequest = require('../models/ReconciliationRequest');
const gepgClient = require('./gepgClient');
const { describeCode } = require('../utils/gepgCodes');

// GePG keeps reconciliation data for 7 days and only serves previous days
const MAX_DAYS_BACK = 7;

function tanzaniaToday() {
  const tzNow = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return new Date(Date.UTC(tzNow.getUTCFullYear(), tzNow.getUTCMonth(), tzNow.getUTCDate()));
}

function validateDate(transactionDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    return { code: '7318', message: 'Invalid reconciliation request date (expected YYYY-MM-DD)' };
  }
  const requested = new Date(`${transactionDate}T00:00:00Z`);
  if (Number.isNaN(requested.getTime()) || requested.toISOString().slice(0, 10) !== transactionDate) {
    return { code: '7318', message: 'Invalid reconciliation request date' };
  }
  const daysBack = Math.round((tanzaniaToday() - requested) / (24 * 60 * 60 * 1000));
  if (daysBack < 1 || daysBack > MAX_DAYS_BACK) {
    return { code: '7319', message: `Reconciliation request date is out of allowable range (must be between ${MAX_DAYS_BACK} days ago and yesterday)` };
  }
  return null;
}

// Sends the request. Returns { ok: true, reqId, response } when GePG accepted it, or { ok: false, reqId, code, message, response }
// when it refused; the request is kept either way (FAILED when refused). Throws when GePG could not be reached.
async function request(transactionDate, { auto = false } = {}) {
  const reqId = gepgClient.generateReqId();
  await ReconciliationRequest.create({ reconciliationRequestId: reqId, spCode: gepgClient.spCode, spSysId: gepgClient.sysCode, transactionDate, auto });

  let response;
  try {
    response = await gepgClient.submitReconciliationRequestWithId(reqId, transactionDate);
  } catch (error) {
    // never reached GePG: not a pending request, nothing will come back for it
    await ReconciliationRequest.markFailed(reqId, null);
    throw error;
  }

  const ack = response.sucSpPmtReqAck;
  const code = ack ? String(ack.AckStsCode || '') : null;
  if (code !== '7101') {
    await ReconciliationRequest.markFailed(reqId, code);
    return {
      ok: false, reqId, code, response,
      message: ack ? `GePG refused the reconciliation request: ${ack.AckStsDesc || describeCode(code) || code}` : 'GePG answered without an acknowledgement (sucSpPmtReqAck); see Logs > To GePG'
    };
  }
  await ReconciliationRequest.markAcknowledged(reqId, code);
  return { ok: true, reqId, response };
}

module.exports = { MAX_DAYS_BACK, validateDate, request };
