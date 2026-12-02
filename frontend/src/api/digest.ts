// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest API
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type { GepgApiResponse } from '../types/gepg';

export interface DigestSettings {
  enabled: boolean;
  sendTime: string;
  days: 'every' | 'weekdays';
  sendEmpty: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface DigestRun {
  id: number;
  scheduled_for: string | null;
  trigger_kind: 'schedule' | 'manual';
  triggered_by: string | null;
  started_at: string;
  finished_at: string | null;
  recipients: number;
  sent: number;
  failed: number;
  deliveries?: DigestDelivery[];
}

export interface DigestDelivery {
  id: number;
  run_id: number | null;
  recipient_name: string | null;
  channel: 'email' | 'sms';
  address: string | null;
  status: 'SENT' | 'FAILED' | 'SKIPPED';
  error: string | null;
  subject: string | null;
  message: string | null;
  created_at: string;
}

export interface ChannelStatus {
  configured: boolean;
  detail: string;
}

export interface DigestOverview {
  settings: DigestSettings;
  nextRun: string | null;
  lastRun: DigestRun | null;
  channels: { email: ChannelStatus; sms: ChannelStatus };
  recipientCount: number;
}

export interface DigestRecipient {
  id: number;
  kind: 'user' | 'contact';
  userId: number | null;
  name: string | null;
  email: string | null;
  mobile: string | null;
  sendEmail: boolean;
  sendSms: boolean;
  sendAlerts: boolean;
  billingSystemId: number | null;
  billingSystemCode: string | null;
  billingSystemName: string | null;
  active: boolean;
  problems: string[];
}

export interface RecipientInput {
  userId?: number;
  name?: string;
  email?: string;
  mobile?: string;
  sendEmail?: boolean;
  sendSms?: boolean;
  sendAlerts?: boolean;
  billingSystemId?: number | null;
  active?: boolean;
}

export interface TemplateVariable {
  key: string;
  label: string;
  example: string;
  kind: 'text' | 'block';
}

export interface DigestTemplate {
  channel: 'email' | 'sms';
  subject: string | null;
  body: string;
  isDefault: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  default: { subject: string | null; body: string };
}

export interface DigestTemplates {
  email: DigestTemplate;
  sms: DigestTemplate;
  variables: TemplateVariable[];
}

export interface DigestPreview {
  channel: 'email' | 'sms';
  subject?: string;
  html?: string;
  message?: string;
  length?: { chars: number; unicode: boolean; segments: number };
  unknown: string[];
  name: string;
}

type Api<T> = GepgApiResponse<T>;

export const digestApi = {
  overview: () => gepgClient.get<Api<DigestOverview>>('/digest'),
  saveSettings: (s: Partial<Pick<DigestSettings, 'enabled' | 'sendTime' | 'days' | 'sendEmpty'>>) =>
    gepgClient.put<Api<DigestSettings>>('/digest/settings', s),

  recipients: () => gepgClient.get<Api<DigestRecipient[]>>('/digest/recipients'),
  addRecipient: (r: RecipientInput) => gepgClient.post<Api<{ id: number }>>('/digest/recipients', r),
  updateRecipient: (id: number, r: RecipientInput) => gepgClient.put<Api<unknown>>(`/digest/recipients/${id}`, r),
  removeRecipient: (id: number) => gepgClient.delete<Api<unknown>>(`/digest/recipients/${id}`),
  testRecipient: (id: number) => gepgClient.post<Api<unknown>>(`/digest/recipients/${id}/test`),

  templates: () => gepgClient.get<Api<DigestTemplates>>('/digest/templates'),
  saveTemplate: (channel: 'email' | 'sms', t: { subject?: string; body: string }) =>
    gepgClient.put<Api<DigestTemplate>>(`/digest/templates/${channel}`, t),
  resetTemplate: (channel: 'email' | 'sms') => gepgClient.delete<Api<DigestTemplate>>(`/digest/templates/${channel}`),
  preview: (p: { channel: 'email' | 'sms'; subject?: string; body: string; recipientId?: number }) =>
    gepgClient.post<Api<DigestPreview>>('/digest/preview', p),

  runNow: () => gepgClient.post<Api<{ runId?: number; recipients: number; sent: number; failed: number }>>('/digest/run'),
  history: (page = 1) =>
    gepgClient.get<Api<{ runs: DigestRun[]; tests: DigestDelivery[]; pagination: { page: number; pages: number; total: number } }>>('/digest/history', { params: { page } }),
};
