// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Payment status colours and what each status means
// └──────────────────────────────────────────────────────────────────────────┘

import type { PaymentStatus } from '../types/gepg';

export const PAYMENT_STATUS_COLOR: Record<PaymentStatus, 'success' | 'warning' | 'primary'> = {
  PENDING: 'warning',
  ACKNOWLEDGED: 'primary',
  PROCESSED: 'success',
};

export const PAYMENT_STATUS_MEANING: Record<PaymentStatus, string> = {
  PENDING: 'Saved, GePG not answered yet',
  ACKNOWLEDGED: 'GePG got our 7101; the billing system has not received it yet',
  PROCESSED: 'The billing system has received the payment',
};

export const paymentStatusColor = (s: string) => PAYMENT_STATUS_COLOR[s as PaymentStatus] ?? 'warning';
export const paymentStatusMeaning = (s: string) => PAYMENT_STATUS_MEANING[s as PaymentStatus] ?? '';
