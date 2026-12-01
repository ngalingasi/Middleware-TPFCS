// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 01/12/2026
// │ Daily digest: says why something could not be loaded, instead of showing an empty tab
// └──────────────────────────────────────────────────────────────────────────┘

import Button from '../../../components/ui/button/Button';

export interface LoadFailure {
  status?: number;
  message: string;
}

// what the browser got back from the server, in a form that can be shown
export function toFailure(err: unknown): LoadFailure {
  const e = err as { response?: { status?: number; data?: { message?: string } }; message?: string };
  return { status: e?.response?.status, message: e?.response?.data?.message ?? e?.message ?? 'No answer from the server' };
}

function hint(status?: number): string {
  if (status === 404) return 'The server does not know this page yet. Deploy the new backend files and restart the server (pm2 restart gepg).';
  if (status === 500) return 'The server failed. The usual cause is that the database was not updated: run npm run migrate on the server, restart it, and look at pm2 logs gepg for the error.';
  if (status === 401 || status === 403) return 'You are not allowed to see this. Sign in again as an administrator.';
  if (!status) return 'The server did not answer. Check that it is running and that the site passes /api/ through.';
  return 'Check pm2 logs gepg on the server.';
}

export default function LoadError({ failure, onRetry }: { failure: LoadFailure; onRetry: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
      <p className="font-medium">
        This could not be loaded{failure.status ? ` (HTTP ${failure.status})` : ''}: {failure.message}
      </p>
      <p className="mt-1">{hint(failure.status)}</p>
      <div className="mt-3">
        <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>
      </div>
    </div>
  );
}
