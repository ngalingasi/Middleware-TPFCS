// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Date formatting shared by the dashboard pages
// └──────────────────────────────────────────────────────────────────────────┘

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

// a plain date (YYYY-MM-DD) is read as-is, so no timezone can move it to another day
function toDate(value: string | Date): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const d = plain ? new Date(Number(plain[1]), Number(plain[2]) - 1, Number(plain[3])) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 30 Nov 2026 */
export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = toDate(value);
  return d ? `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : String(value);
}

/** 30 Nov 2026, 14:05 */
export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const d = toDate(value);
  return d ? `${formatDate(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : String(value);
}
