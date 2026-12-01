// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Caller helper: which billing system is calling, and its bill ids
// └──────────────────────────────────────────────────────────────────────────┘

const Bill = require('../models/Bill');
const customerAccount = require('./customerAccount');
const BillingSystem = require('../models/BillingSystem');
const timezone = require('./timezone');

// GePG's BillId is String(100); the system code and a dash are added in front of the caller's own reference
const MAX_REF_LENGTH = 87;

// Who a new bill is for and who created it. A billing system's own call: { system, origin: 'api' }.
// Staff on the dashboard: { system: null, origin: 'dashboard' }, or, when they pick a billing system
// (it was unreachable and they need the control number), { system, origin: 'dashboard' }.
async function ownerOf(req) {
  if (req.billingSystem) return { system: req.billingSystem, origin: 'api' };
  const id = req.body && req.body.billingSystemId;
  if (id === undefined || id === null || id === '') return { system: null, origin: 'dashboard' };
  const system = await BillingSystem.findById(Number(id));
  if (!system || system.status !== 'ACTIVE') {
    return { error: { code: '7242', message: 'The chosen billing system does not exist or is not active' } };
  }
  return { system, origin: 'dashboard' };
}

// the same answer, from what the owner middleware already worked out
function ownerFrom(req) {
  return req.owner || { system: req.billingSystem || null, origin: req.billingSystem ? 'api' : 'dashboard' };
}

// MAN-20261201-0042: a reference staff can give a bill before they know the billing system's own invoice number
function manualRef(date = new Date()) {
  const day = timezone.today(date).replace(/-/g, '');
  return `MAN-${day}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
}

// null when the caller is a dashboard user rather than a billing system
function systemOf(req) {
  return req.billingSystem || null;
}

/**
 * Prepares a new bill for saving. A billing system's reference becomes
 * "<CODE>-<reference>" at GePG, so two systems can use the same reference.
 * Returns { bill } or { error: { code, message } }.
 */
function prepare(system, body, actor, origin = system ? 'api' : 'dashboard') {
  const ref = String(body.billId === undefined || body.billId === null ? '' : body.billId).trim();

  if (body.custAccnt !== undefined && body.custAccnt !== null && String(body.custAccnt).trim().length > customerAccount.MAX_LENGTH) {
    return { error: { code: '7242', message: `custAccnt can be at most ${customerAccount.MAX_LENGTH} characters` } };
  }
  // GePG needs a customer account on every bill; the bridge makes one when the caller has none
  const custAccnt = customerAccount.resolve(body.custAccnt, system && system.code, body.payerId);

  // CustIdTyp: 1 NIN, 2 Zanzibar ID, 3 driving licence, 4 TIN, 5 any other ID (the default).
  // With 4 the TIN goes in CustId and GePG also wants CustTin, so it is copied when missing.
  const rawType = body.custIdTyp === undefined || body.custIdTyp === null ? '' : String(body.custIdTyp).trim();
  if (rawType && !/^[1-5]$/.test(rawType)) {
    return { error: { code: '7242', message: 'custIdTyp must be 1 to 5 (1 NIN, 2 Zanzibar ID, 3 driving licence, 4 TIN, 5 any other ID)' } };
  }
  const custIdTyp = rawType || '5';

  // BillPayOpt: 1 full, 2 partial (instalments), 3 exact, 4 any amount, 5 limited
  const rawOpt = body.billPayOption === undefined || body.billPayOption === null || body.billPayOption === '' ? '' : String(body.billPayOption).trim();
  if (rawOpt && !/^[1-5]$/.test(rawOpt)) {
    return { error: { code: '7242', message: 'billPayOption must be 1 to 5 (1 full, 2 partial, 3 exact, 4 any amount, 5 limited)' } };
  }
  const billPayOption = Number(rawOpt || 1);

  // MinPayAmt: the smallest instalment GePG will take (matters for partial, any amount and limited bills)
  let minPayAmt = body.minPayAmt;
  if (minPayAmt !== undefined && minPayAmt !== null && minPayAmt !== '') {
    minPayAmt = Number(minPayAmt);
    const billAmount = Number(body.billAmount);
    if (!Number.isFinite(minPayAmt) || minPayAmt <= 0) {
      return { error: { code: '7242', message: 'minPayAmt must be a number greater than zero' } };
    }
    if (Number.isFinite(billAmount) && minPayAmt > billAmount) {
      return { error: { code: '7242', message: 'minPayAmt cannot be more than billAmount' } };
    }
  } else {
    minPayAmt = undefined;
  }
  const custTin = String(body.custTin || '').trim() || (custIdTyp === '4' ? String(body.payerId || '').trim() : '');

  if (!system) {
    return { bill: { ...body, billId: ref, custAccnt, custIdTyp, custTin, billPayOption, minPayAmt, origin, generatedBy: actor } };
  }
  if (!ref) {
    return { error: { code: '7227', message: 'Bill ID is required' } };
  }
  if (ref.length > MAX_REF_LENGTH) {
    return { error: { code: '7242', message: `billId can be at most ${MAX_REF_LENGTH} characters` } };
  }

  return {
    bill: {
      ...body,
      billId: `${system.code}-${ref}`,
      externalRef: ref,
      custAccnt,
      custIdTyp,
      custTin,
      billPayOption,
      minPayAmt,
      origin,
      billingSystemId: system.id,
      generatedBy: actor
    }
  };
}

// a billing system finds only its own bills (by its reference); dashboard users find any by GePG id
async function resolveBill(req, ref) {
  const system = systemOf(req);
  return system ? Bill.findForSystem(system.id, ref) : Bill.findById(ref);
}

// what a duplicate looks like to the caller
function isDuplicate(error) {
  return error && error.code === 'ER_DUP_ENTRY';
}

module.exports = { MAX_REF_LENGTH, systemOf, ownerOf, ownerFrom, manualRef, prepare, resolveBill, isDuplicate };
