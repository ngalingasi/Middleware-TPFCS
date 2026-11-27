// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 27/11/2026
// │ Customer account: the CustAccnt GePG requires on every bill
// └──────────────────────────────────────────────────────────────────────────┘

const crypto = require('crypto');

// GePG refuses a bill whose CustAccnt is empty (7385). A billing system may send its own
// customer or service number; when it does not, the bridge makes one from the system code
// and the payer id. The same payer of the same system always gets the same number.
const MAX_LENGTH = 50;
const GENERATED_LENGTH = 30;
const DASHBOARD_PREFIX = 'TPF';

const clean = (value) => String(value === undefined || value === null ? '' : value).toUpperCase().replace(/[^A-Z0-9]+/g, '');

function generate(systemCode, payerId) {
  const prefix = clean(systemCode) || DASHBOARD_PREFIX;
  const payer = clean(payerId);
  const account = `${prefix}-${payer}`;
  if (payer && account.length <= GENERATED_LENGTH) return account;
  // a payer id too long (or with no letters or digits) becomes a short, stable fingerprint of it
  const digest = crypto.createHash('sha256').update(String(payerId || '')).digest('hex').slice(0, 12).toUpperCase();
  return `${prefix}-${digest}`.slice(0, GENERATED_LENGTH);
}

// what to use for a bill: the caller's own value, or a generated one
function resolve(provided, systemCode, payerId) {
  const own = String(provided === undefined || provided === null ? '' : provided).trim();
  return own || generate(systemCode, payerId);
}

module.exports = { MAX_LENGTH, generate, resolve };
