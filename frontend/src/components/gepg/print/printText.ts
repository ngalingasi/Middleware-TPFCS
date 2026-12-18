// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 18/12/2026
// │ Text helpers for printed bills and receipts
// └──────────────────────────────────────────────────────────────────────────┘

// "TANZANIA POLICE FORCE CORPORATION SOLE" -> "Tanzania Police Force Corporation Sole", so the footer reads like normal text
export function titleCase(text: string): string {
  return text.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}
