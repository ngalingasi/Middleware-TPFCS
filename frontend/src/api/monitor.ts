// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Monitor API: health, alerts and the automation settings
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type { GepgApiResponse } from '../types/gepg';

export interface HealthAlert {
  id: number;
  alert_key: string;
  severity: 'critical' | 'warning';
  title: string;
  detail: string | null;
  opened_at: string;
  last_notified_at: string | null;
  notify_count: number;
}

export interface ExceptionGroup {
  kind: string;
  title: string;
  items: Array<{ label: string; detail: string; to: string }>;
}

export interface AutoReconStatus {
  settings: AutomationSettings;
  forDate: string;
  action: 'off' | 'done' | 'wait' | 'gave-up' | 'send' | 'invalid-date';
  reason: string | null;
  triesToday: number;
  done: boolean;
  lastAuto: { reconciliation_request_id: string; transaction_date: string; status: string; status_code: string | null; differences: number | null; created_at: string } | null;
}

export interface AutomationSettings {
  autoRecon: { enabled: boolean; time: string; retryMinutes: number; maxTries: number };
  alerts: { enabled: boolean; gepg: boolean; events: boolean; recon: boolean; cert: boolean; certDays: number };
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface CertificateHealth {
  installed: boolean;
  subject?: string | null;
  validTo?: string | null;
  daysLeft?: number | null;
  expired?: boolean;
  usable?: boolean;
}

export interface Health {
  status: 'ok' | 'warning' | 'critical';
  reasons: string[];
  hours: number;
  environment: string;
  gepg: {
    requests: number; succeeded: number; failed: number; successRate: number | null; avgMs: number | null; p95Ms: number | null;
    lastSuccess: string | null; lastFailure: { at: string; error: string | null } | null;
    byOperation: Array<{ operation: string; requests: number; succeeded: number; avgMs: number | null }>;
    hourly: Array<{ hour: string; requests: number; failed: number; avgMs: number | null }>;
    replyCodes: Array<{ code: string; count: number }>;
    callbacks: Array<{ code: string; count: number }>;
  };
  outbox: { pending: number; dead: number; oldestPendingMinutes: number | null; bySystem: Array<{ system: string; status: string; count: number }> };
  certificates: { signing: CertificateHealth; gepgPublic: CertificateHealth };
  reconciliation: AutoReconStatus;
  alerts: HealthAlert[];
  exceptions: ExceptionGroup[];
  exceptionCount: number;
  automation: AutomationSettings;
  channels: { email: { configured: boolean; detail: string }; sms: { configured: boolean; detail: string } };
  generatedAt: string;
}

type Api<T> = GepgApiResponse<T>;

export const monitorApi = {
  health: (hours = 24) => gepgClient.get<Api<Health>>('/monitor/health', { params: { hours } }),
  checkAlerts: () => gepgClient.post<Api<{ opened: number; resolved: number }>>('/monitor/alerts/check'),
  dismissAlert: (id: number) => gepgClient.post<Api<unknown>>(`/monitor/alerts/${id}/dismiss`),
  automation: () => gepgClient.get<Api<AutoReconStatus>>('/monitor/automation'),
  saveAutomation: (s: { autoRecon?: Partial<AutomationSettings['autoRecon']>; alerts?: Partial<AutomationSettings['alerts']> }) =>
    gepgClient.put<Api<AutoReconStatus>>('/monitor/automation', s),
  reconcileNow: () => gepgClient.post<Api<unknown>>('/monitor/automation/reconcile-now'),
};
