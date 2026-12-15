// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Bill validation rules shared by the dashboard routes and /api/v1
// └──────────────────────────────────────────────────────────────────────────┘

const { body } = require('express-validator');
const GfsCode = require('../models/GfsCode');
const caller = require('../utils/caller');

// what is wrong with the codes a billing system used, or null when all are its own
function gfsProblem(system, result) {
  if (result.unknown.length > 0) return `Unknown or inactive GFS code(s): ${result.unknown.join(', ')}`;
  if (result.notLinked.length > 0) {
    return `GFS code(s) not linked to billing system ${system.code}: ${result.notLinked.join(', ')}. Ask an admin to link them.`;
  }
  return null;
}

// ---- checks that stop bad requests here, before they are sent to GePG (shared with the bulk endpoint) ----

// null when the date is a real calendar date in the future; otherwise what is wrong with it
function expiryProblem(value, now = new Date()) {
  if (value === undefined || value === null || String(value).trim() === '') return 'Bill expiry date is required';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(value).trim());
  if (!m) return 'Invalid expiry date format (use YYYY-MM-DD or YYYY-MM-DDTHH:MM:SS)';
  const [y, mo, d, h, mi, sec] = [m[1], m[2], m[3], m[4] || '0', m[5] || '0', m[6] || '0'].map(Number);
  const date = new Date(y, mo - 1, d, h, mi, sec);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d || h > 23 || mi > 59 || sec > 59) {
    return 'The expiry date does not exist in the calendar';
  }
  if (date <= now) return 'The bill expiry date must be in the future';
  return null;
}

// a date typed without a time means that day in local (Tanzania) time, never midnight UTC; null when it is not a date
function parseLocal(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(value === undefined || value === null ? '' : value).trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] || '0', m[5] || '0', m[6] || '0'].map(Number);
  const date = new Date(y, mo - 1, d, h, mi, s);
  return Number.isNaN(date.getTime()) ? null : date;
}

const cents = (n) => Math.round(Number(n) * 100);

// the bill's amount (and its TZS equivalent) must be the total of its items
function totalsProblem(bill) {
  const items = Array.isArray(bill && bill.items) ? bill.items : [];
  if (items.length === 0 || !Number.isFinite(Number(bill.billAmount))) return null;
  const sum = items.reduce((a, i) => a + cents(i && i.billItemAmount), 0);
  if (Number.isFinite(sum) && sum !== cents(bill.billAmount)) {
    return `The bill amount (${Number(bill.billAmount)}) must equal the total of its items (${sum / 100})`;
  }
  const withEquiv = items.every((i) => i && i.billItemEquivAmount !== undefined && i.billItemEquivAmount !== null && i.billItemEquivAmount !== '');
  if (withEquiv && bill.billEquivAmount !== undefined && bill.billEquivAmount !== null && bill.billEquivAmount !== '') {
    const eq = items.reduce((a, i) => a + cents(i.billItemEquivAmount), 0);
    if (Number.isFinite(eq) && eq !== cents(bill.billEquivAmount)) {
      return `The equivalent amount (${Number(bill.billEquivAmount)}) must equal the total of the item equivalent amounts (${eq / 100})`;
    }
  }
  return null;
}

// GePG: a bill with more than one item may not be partial (2) or limited (5)
function payOptionProblem(bill) {
  const items = Array.isArray(bill && bill.items) ? bill.items : [];
  if (items.length > 1 && [2, 5].includes(Number(bill.billPayOption))) {
    return 'A bill with more than one item cannot be partial or limited (payment option 2 or 5). Use full, exact or any amount, or one item.';
  }
  return null;
}

// a currency is a three-letter code (TZS, USD, EUR); GePG says which ones it supports
function currencyProblem(bill) {
  const c = bill && bill.currency;
  if (c === undefined || c === null || String(c).trim() === '') return null; // the bridge defaults to TZS
  if (!/^[A-Za-z]{3}$/.test(String(c).trim())) return `Invalid currency "${c}": use a three-letter code such as TZS, USD or EUR`;
  const rate = bill.exchRate;
  if (rate !== undefined && rate !== null && rate !== '' && !(Number(rate) > 0)) return 'The exchange rate must be a number greater than zero';
  return null;
}

const billValidation = [
  body('billId').notEmpty().withMessage('Bill ID is required'),
  // SIT BP001_10: zero and negative bill amounts must be rejected as
  // invalid request data (GePG code 7242) - isNumeric alone let both through.
  body('billAmount').isFloat({ gt: 0 }).withMessage('Bill amount must be a number greater than zero'),
  body('items.*.billItemAmount').isFloat({ gt: 0 }).withMessage('Each bill item amount must be a number greater than zero'),
  body('billExpiryDate').custom((v) => {
    const problem = expiryProblem(v);
    if (problem) throw new Error(problem);
    return true;
  }),
  body('billAmount').custom((v, { req }) => {
    const problem = totalsProblem(req.body);
    if (problem) throw new Error(problem);
    return true;
  }),
  body('currency').custom((v, { req }) => {
    const problem = currencyProblem(req.body);
    if (problem) throw new Error(problem);
    return true;
  }),
  body('billPayOption').custom((v, { req }) => {
    const problem = payOptionProblem(req.body);
    if (problem) throw new Error(problem);
    return true;
  }),
  body('payerId').notEmpty().withMessage('Payer ID is required'),
  body('payerName').notEmpty().withMessage('Payer name is required'),
  body('items').isArray({ min: 1 }).withMessage('At least one bill item is required'),
  body('items').custom(async (items, { req }) => {
    if (!Array.isArray(items)) return true; // the isArray rule above already covers this case
    const submitted = [...new Set(items.map(i => i && i.gfsCode).filter(Boolean))];
    if (submitted.length === 0) return true;

    // the billing system the bill is for: the caller itself, or the one staff picked on the dashboard
    const system = caller.ownerFrom(req).system;

    // a dashboard bill with no billing system may use any active code
    if (!system) {
      const valid = await GfsCode.findActiveCodesIn(submitted);
      const invalid = submitted.filter(c => !valid.includes(c));
      if (invalid.length > 0) throw new Error(`Unknown or inactive GFS code(s): ${invalid.join(', ')}`);
      return true;
    }

    // a billing system may only use the codes linked to it, so one system cannot bill another's revenue
    const problem = gfsProblem(system, await GfsCode.classifyFor(system.id, submitted));
    if (problem) throw new Error(problem);
    return true;
  })
];

// works out who a new bill is for before the rules run; staff may pick a billing system
async function resolveOwner(req, res, next) {
  try {
    const owner = await caller.ownerOf(req);
    if (owner.error) return res.status(400).json({ success: false, code: owner.error.code, message: owner.error.message });
    req.owner = owner;
    next();
  } catch (error) {
    next(error);
  }
}

const reuseValidation = [
  body('paymentControlNumber').notEmpty().withMessage('paymentControlNumber is required for reuse'),
  body('reuseReason').trim().notEmpty().withMessage('reuseReason is required for reuse')
];

module.exports = { billValidation, reuseValidation, gfsProblem, resolveOwner, expiryProblem, totalsProblem, payOptionProblem, currencyProblem, parseLocal };
