// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ App routes
// └──────────────────────────────────────────────────────────────────────────┘

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router';
import { FEATURES } from './config/features';
import { ScrollToTop } from './components/common/ScrollToTop';
import { GepgAuthProvider } from './context/GepgAuthContext';
import GepgProtectedRoute from './components/tpfcs/GepgProtectedRoute';
import GepgAppLayout from './layout/GepgAppLayout';
import { ToastContainer } from './components/tpfcs/Toast';

// Auth
import GepgSignIn from './pages/Gepg/SignIn';
import ChangePasswordPage from './pages/Gepg/ChangePasswordPage';

// Dashboard
import GepgDashboard from './pages/Gepg/Dashboard';

// Bills
import BillsListPage from './pages/Gepg/BillsListPage';
import BillDetailPage from './pages/Gepg/BillDetailPage';
import BillCreatePage from './pages/Gepg/BillCreatePage';
import BillBulkPage from './pages/Gepg/BillBulkPage';
import BillPrintPage from './pages/Gepg/BillPrintPage';
import ReceiptPrintPage from './pages/Gepg/ReceiptPrintPage';

// Payments
import PaymentsListPage from './pages/Gepg/PaymentsListPage';
import PaymentDetailPage from './pages/Gepg/PaymentDetailPage';

// Reconciliation
import ReconciliationListPage from './pages/Gepg/ReconciliationListPage';
import ReconciliationDetailPage from './pages/Gepg/ReconciliationDetailPage';

// Admin
import GepgUsersPage from './pages/Gepg/UsersPage';
import ApiKeysPage from './pages/Gepg/ApiKeysPage';
import GfsCodesPage from './pages/Gepg/GfsCodesPage';
import SettingsPage from './pages/Gepg/SettingsPage';
import BillingSystemsPage from './pages/Gepg/BillingSystemsPage';
import OutboxPage from './pages/Gepg/OutboxPage';
import LogsPage from './pages/Gepg/LogsPage';
import DigestPage from './pages/Gepg/DigestPage';
import ReportsPage from './pages/Gepg/ReportsPage';
import HealthPage from './pages/Gepg/HealthPage';
import DeveloperPage from './pages/Gepg/DeveloperPage';
import ProfilePage from './pages/Gepg/ProfilePage';

// Fallback
import NotFound from './pages/OtherPage/NotFound';

export default function App() {
  return (
    <GepgAuthProvider>
      <ToastContainer />
      <Router>
        <ScrollToTop />
        <Routes>
          {/* Public */}
          <Route path="/signin" element={<GepgSignIn />} />

          {/* All authenticated users */}
          <Route element={<GepgProtectedRoute />}>
            <Route path="/change-password" element={<ChangePasswordPage />} />

            {/* Print views sit outside GepgAppLayout so only the document prints */}
            <Route path="/bills/:billId/print" element={<BillPrintPage />} />
            <Route path="/payments/:paymentId/receipt" element={<ReceiptPrintPage />} />

            <Route element={<GepgAppLayout />}>
              <Route index path="/" element={<GepgDashboard />} />

              <Route path="/bills" element={<BillsListPage />} />
              <Route path="/bills/new" element={<BillCreatePage />} />
              <Route path="/bills/bulk" element={<BillBulkPage />} />
              <Route path="/bills/:billId" element={<BillDetailPage />} />

              <Route path="/payments" element={<PaymentsListPage />} />
              <Route path="/payments/:paymentId" element={<PaymentDetailPage />} />

              <Route path="/reconciliation" element={<ReconciliationListPage />} />
              <Route path="/reconciliation/:requestId" element={<ReconciliationDetailPage />} />

              <Route path="/reports" element={<ReportsPage />} />

              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Admin only */}
          <Route element={<GepgProtectedRoute adminOnly />}>
            <Route element={<GepgAppLayout />}>
              <Route path="/users" element={<GepgUsersPage />} />
              <Route path="/api-keys" element={<ApiKeysPage />} />
              <Route path="/gfs-codes" element={<GfsCodesPage />} />
              <Route path="/billing-systems" element={<BillingSystemsPage />} />
              <Route path="/outbox" element={<OutboxPage />} />
              <Route path="/logs" element={<LogsPage />} />
              <Route path="/digest" element={<DigestPage />} />
              <Route path="/health" element={<HealthPage />} />
              <Route path="/developer" element={FEATURES.developer ? <DeveloperPage /> : <Navigate to="/" replace />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Router>
    </GepgAuthProvider>
  );
}
