// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Tanzanian phone numbers: one format (255XXXXXXXXX) for storing and sending SMS
// └──────────────────────────────────────────────────────────────────────────┘

// "0712 345 678", "+255712345678", "712345678" -> "255712345678"; null when it is not a Tanzanian mobile number
function normalize(value) {
  const digits = String(value === undefined || value === null ? '' : value).replace(/[\s\-()]/g, '').replace(/^\+/, '');
  if (!/^\d+$/.test(digits)) return null;
  let full = digits;
  if (digits.startsWith('255')) full = digits;
  else if (digits.startsWith('0')) full = `255${digits.slice(1)}`;
  else if (digits.length === 9) full = `255${digits}`;
  return /^255\d{9}$/.test(full) ? full : null;
}

// 255712***678, for showing a number without exposing all of it
function mask(value) {
  const n = normalize(value);
  return n ? `${n.slice(0, 6)}***${n.slice(-3)}` : '';
}

module.exports = { normalize, mask };
