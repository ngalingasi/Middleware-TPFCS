// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ GePG bill payment options (BillPayOpt), spec section 5
// └──────────────────────────────────────────────────────────────────────────┘

export const PAY_OPTIONS = [
  { value: '1', label: '1 - Full', hint: 'Paid in one go, with at least the billed amount.' },
  { value: '2', label: '2 - Partial', hint: 'Paid in instalments; the last one must cover what is left.' },
  { value: '3', label: '3 - Exact', hint: 'Paid in one go, with exactly the billed amount.' },
  { value: '4', label: '4 - Any amount', hint: 'Any amount above zero is accepted.' },
  { value: '5', label: '5 - Limited', hint: 'One or more instalments; the last one must equal what is left.' },
] as const;

// options where a minimum instalment means something
export const USES_MIN_PAY = new Set(['2', '4', '5']);

export const payOptionLabel = (v?: number | string | null) =>
  PAY_OPTIONS.find((o) => o.value === String(v ?? ''))?.label.replace(/^\d - /, '') ?? String(v ?? '—');
