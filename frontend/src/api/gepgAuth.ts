// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ GePG auth API
// └──────────────────────────────────────────────────────────────────────────┘

import gepgClient from './gepgClient';
import type {
  GepgApiResponse,
  GepgLoginResponse,
  GepgUser,
  SendOtpData,
  ValidateCredentialsData,
} from '../types/gepg';

export const gepgAuthApi = {
  login: (username: string, password: string) =>
    gepgClient.post<GepgApiResponse<GepgLoginResponse>>('/auth/login', { username, password }),

  logout: () => gepgClient.post('/auth/logout'),

  getMe: () => gepgClient.get<GepgApiResponse<GepgUser>>('/auth/me'),

  changePassword: (currentPassword: string, newPassword: string) =>
    gepgClient.post('/auth/change-password', { currentPassword, newPassword }),

  // Admin only - create a new dashboard user
  register: (data: { username: string; email: string; mobile?: string; password: string; fullName: string; role: string }) =>
    gepgClient.post<GepgApiResponse<GepgUser>>('/auth/register', data),

  // OTP login flow (3 steps)
  validateCredentials: (login: string, password: string) =>
    gepgClient.post<GepgApiResponse<ValidateCredentialsData> & { mustChangePassword?: boolean }>(
      '/auth/validate-credentials',
      { login, password }
    ),

  // steps 2 and 3 take the preauthToken from validate-credentials (the server no longer accepts a bare username)
  sendOtp: (preauthToken: string, channel: 'email' | 'sms') =>
    gepgClient.post<GepgApiResponse<SendOtpData>>('/auth/send-otp', { preauthToken, channel }),

  verifyOtp: (preauthToken: string, otp: string) =>
    gepgClient.post<GepgApiResponse<GepgLoginResponse>>('/auth/verify-otp', { preauthToken, otp }),
};
