// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ GePG users API
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type { GepgApiResponse, GepgPaginatedResponse, GepgUser } from '../types/gepg';

export const gepgUsersApi = {
  list: (page = 1, limit = 20) =>
    gepgClient.get<GepgPaginatedResponse<GepgUser>>('/users', { params: { page, limit } }),

  get: (id: number) => gepgClient.get<GepgApiResponse<GepgUser>>(`/users/${id}`),

  update: (id: number, data: Partial<Pick<GepgUser, 'email' | 'full_name' | 'role' | 'status' | 'mobile'>>) =>
    gepgClient.put<GepgApiResponse<GepgUser>>(`/users/${id}`, {
      email: data.email,
      mobile: data.mobile,
      fullName: data.full_name,
      role: data.role,
      status: data.status,
    }),

  delete: (id: number) => gepgClient.delete(`/users/${id}`),

  resetPassword: (id: number, newPassword: string) =>
    gepgClient.post(`/users/${id}/reset-password`, { newPassword }),

  // a user's own active sign-ins (admins may read anyone's)
  sessions: (id: number) => gepgClient.get<GepgApiResponse<UserSession[]>>(`/users/${id}/sessions`),
};

export interface UserSession {
  id: number;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  expires_at: string;
}
