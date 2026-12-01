// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Change password page: now the Password tab of the profile page
// └──────────────────────────────────────────────────────────────────────────┘

import { Navigate } from 'react-router';

// old links and bookmarks to /change-password land on the profile's Password tab
export default function ChangePasswordPage() {
  return <Navigate to="/profile?tab=password" replace />;
}
