// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Profile page: account details, password and active sign-ins, as tabs
// └──────────────────────────────────────────────────────────────────────────┘

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import PageBreadcrumb from '../../components/common/PageBreadCrumb';
import PageMeta from '../../components/common/PageMeta';
import Badge from '../../components/ui/badge/Badge';
import ChangePasswordForm from '../../components/gepg/ChangePasswordForm';
import { useGepgAuth } from '../../store/gepgAuthStore';
import { gepgAuthApi } from '../../api/gepgAuth';
import { gepgUsersApi, type UserSession } from '../../api/gepgUsers';
import type { GepgUser } from '../../types/gepg';
import { formatDateTime } from '../../utils/format';

const TABS = [
  { id: 'account', label: 'Account' },
  { id: 'password', label: 'Password' },
  { id: 'sessions', label: 'Signed-in devices' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const ROLE_MEANING: Record<string, string> = {
  ADMIN: 'Full access, including settings, users, certificates and logs',
  USER: 'Can create and manage bills and payments',
  VIEWER: 'Read-only access',
};

// "Chrome on macOS" from a user agent; enough to recognise one's own devices
function describeAgent(ua?: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl|PostmanRuntime|insomnia|bruno/i.test(ua) ? 'API client' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <div className="mt-0.5 text-sm font-medium text-gray-800 dark:text-white/90">{children}</div>
    </div>
  );
}

function AccountTab({ user }: { user: GepgUser }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Full name">{user.full_name || '—'}</Field>
        <Field label="Username">{user.username}</Field>
        <Field label="Email">{user.email || '—'}</Field>
        <Field label="Status">
          <Badge color={user.status === 'ACTIVE' || !user.status ? 'success' : 'warning'} size="sm">
            {user.status ?? 'ACTIVE'}
          </Badge>
        </Field>
        <Field label="Role">
          <Badge color={user.role === 'ADMIN' ? 'primary' : 'light'} size="sm">
            {user.role}
          </Badge>
          <p className="mt-1 text-xs font-normal text-gray-500 dark:text-gray-400">{ROLE_MEANING[user.role] ?? ''}</p>
        </Field>
        <Field label="Last sign-in">{formatDateTime(user.last_login)}</Field>
        <Field label="Member since">{formatDateTime(user.created_at)}</Field>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        To change your name, email or role, ask an administrator (Users page).
      </p>
    </div>
  );
}

function SessionsTab({ userId }: { userId: number }) {
  const [sessions, setSessions] = useState<UserSession[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    gepgUsersApi
      .sessions(userId)
      .then((res) => setSessions(res.data.data))
      .catch(() => setError('Could not load your sessions'));
  }, [userId]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!sessions) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Where your account is signed in now. Changing your password signs out all of them except this one.
      </p>
      {sessions.length === 0 && <p className="text-sm text-gray-500">No active sessions.</p>}
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-gray-800 dark:text-white/90">{describeAgent(s.user_agent)}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400" title={s.user_agent ?? ''}>
                IP {s.ip_address || 'unknown'}
              </p>
            </div>
            <div className="text-right text-xs text-gray-500 dark:text-gray-400">
              <p>Signed in {formatDateTime(s.created_at)}</p>
              <p>Expires {formatDateTime(s.expires_at)}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ProfilePage() {
  const { user: storedUser } = useGepgAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [user, setUser] = useState<GepgUser | null>(storedUser);

  const requested = searchParams.get('tab');
  const tab: TabId = TABS.some((t) => t.id === requested) ? (requested as TabId) : 'account';

  // the stored user can be old; /auth/me has the last sign-in and status
  useEffect(() => {
    gepgAuthApi
      .getMe()
      .then((res) => setUser(res.data.data))
      .catch(() => undefined);
  }, []);

  if (!user) return null;

  const initial = (user.full_name || user.username || '?').charAt(0).toUpperCase();

  return (
    <div>
      <PageMeta title="Profile | Tanzania Police Force Corporation Sole" description="Your profile" />
      <PageBreadcrumb pageTitle="Profile" />

      <div className="max-w-3xl rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center gap-4 border-b border-gray-100 p-5 dark:border-gray-800">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-500 text-xl font-semibold text-white">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-gray-800 dark:text-white/90">{user.full_name || user.username}</p>
            <p className="truncate text-sm text-gray-500 dark:text-gray-400">
              @{user.username}
              {user.email ? ` · ${user.email}` : ''}
            </p>
          </div>
          <Badge color={user.role === 'ADMIN' ? 'primary' : 'light'} size="sm">
            {user.role}
          </Badge>
        </div>

        <div className="flex gap-1 border-b border-gray-100 px-5 dark:border-gray-800" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setSearchParams(t.id === 'account' ? {} : { tab: t.id }, { replace: true })}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === t.id
                  ? 'border-brand-500 text-brand-600 dark:text-brand-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === 'account' && <AccountTab user={user} />}
          {tab === 'password' && <ChangePasswordForm />}
          {tab === 'sessions' && <SessionsTab userId={user.id} />}
        </div>
      </div>
    </div>
  );
}
