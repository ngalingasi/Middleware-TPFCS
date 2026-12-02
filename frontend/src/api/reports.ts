// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 02/12/2026
// │ Reports API: view a report, or download it as CSV, Excel or PDF
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type { GepgApiResponse } from '../types/gepg';

export type ReportColumnType = 'text' | 'int' | 'money' | 'date' | 'datetime';

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportColumnType;
}

export interface Report {
  id: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number | string> | null;
  note: string | null;
  chart?: { type: 'bar'; labelKey: string; valueKey: string };
}

export interface ReportInfo {
  id: string;
  title: string;
  description: string;
  filters: Array<'range' | 'groupBy' | 'system' | 'date' | 'status'>;
}

export interface ReportCatalog {
  reports: ReportInfo[];
  groups: Record<string, string>;
  systems: Array<{ id: number; code: string; name: string }>;
}

export interface DashboardSummary {
  daily: Array<{ grp: string; currency: string; payments: number; amount: number }>;
  channels: Array<{ grp: string; currency: string; payments: number; amount: number }>;
  codes: Array<{ grp: string; currency: string; payments: number; amount: number }>;
  ageing: Array<{ bucket: string; currency: string; bills: number; outstanding: number }>;
}

export type ReportParams = Record<string, string | undefined>;

const clean = (p: ReportParams) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''));

export const reportsApi = {
  catalog: () => gepgClient.get<GepgApiResponse<ReportCatalog>>('/reports'),
  summary: () => gepgClient.get<GepgApiResponse<DashboardSummary>>('/reports/summary'),
  run: (id: string, params: ReportParams) => gepgClient.get<GepgApiResponse<Report>>(`/reports/${id}`, { params: clean(params) }),

  // downloads the file with the sign-in token, then saves it from a temporary link
  download: async (id: string, params: ReportParams, format: 'csv' | 'xlsx' | 'pdf') => {
    const res = await gepgClient.get(`/reports/${id}`, { params: { ...clean(params), format }, responseType: 'blob' });
    const disposition = String(res.headers['content-disposition'] ?? '');
    const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `report.${format}`;
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
