// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Reconciliation API
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type {
  GepgApiResponse,
  GepgPaginatedResponse,
  ReconciliationRequest,
  ReconciliationRequestDetail,
} from '../types/gepg';

export interface ReconciliationListParams {
  page?: number;
  limit?: number;
  status?: string;
  startDate?: string;
  endDate?: string;
}

export const reconciliationApi = {
  list: (params?: ReconciliationListParams) =>
    gepgClient.get<GepgPaginatedResponse<ReconciliationRequest>>('/reconciliation', { params }),

  get: (requestId: string) =>
    gepgClient.get<GepgApiResponse<ReconciliationRequestDetail>>(`/reconciliation/${requestId}`),

  // GePG v5 (section 7.2) asks only for the date: there is no option tag any more
  submitRequest: (transactionDate: string) =>
    gepgClient.post<GepgApiResponse<unknown>>('/reconciliation/request', { transactionDate }),
};
