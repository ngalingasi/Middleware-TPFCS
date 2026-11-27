// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 27/11/2026
// │ Timezone: the whole bridge runs on Tanzania time, whatever the server is set to
// └──────────────────────────────────────────────────────────────────────────┘

require('dotenv').config();

// Servers are often on UTC while GePG, payers and staff are on East Africa Time (UTC+3).
// TZ in .env can change it; it must be set before any date is made, so this file is loaded first.
process.env.TZ = process.env.TZ || 'Africa/Dar_es_Salaam';

const pad = (n) => String(n).padStart(2, '0');

// '+03:00': given to MySQL so NOW(), CURRENT_TIMESTAMP and stored dates agree with Node
function offset(date = new Date()) {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  const abs = Math.abs(minutes);
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

// GePG's DateAndTime: YYYY-MM-DDTHH:MM:SS in local (Tanzania) time, no zone suffix
function gepgDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// today's date in local time, YYYY-MM-DD (toISOString would give the UTC date)
function today(value = new Date()) {
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

module.exports = { offset, gepgDateTime, today, zone: process.env.TZ };
