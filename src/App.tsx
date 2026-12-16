import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/layout/AdminLayout';
import { AccountsPage } from './pages/admin/AccountsPage';
import { ActivityLogPage, ReportsPage, SettingsPage } from './pages/admin/AdminOpsPages';
import { CreateOrderPage } from './pages/admin/CreateOrderPage';
import { CustomersPage, MerchantsPage, StaffDirectoryPage } from './pages/admin/DirectoryPages';
import { DispatchPage } from './pages/admin/DispatchPage';
import { OrderDetailPage } from './pages/admin/OrderDetailPage';
import { OrdersListPage } from './pages/admin/OrdersListPage';
import { OverviewPage } from './pages/admin/OverviewPage';
import { ReconciliationPage } from './pages/admin/ReconciliationPage';
import { TrackingAdminPage } from './pages/admin/TrackingAdminPage';
import { PublicTrackingPage } from './pages/public/PublicTrackingPage';
import { StaffMobileLayout } from './pages/staff/StaffMobileLayout';
import {
  StaffCashPage,
  StaffProfilePage,
  StaffTodayPage,
  StaffTripsPage,
} from './pages/staff/StaffPortalPages';
import { useAppStore } from './store/useAppStore';

export function App() {
  const init = useAppStore((s) => s.init);
  const hydrated = useAppStore((s) => s.hydrated);

  useEffect(() => {
    void init();
  }, [init]);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9F8] text-sm text-[#60716D]">
        Loading Easy Way workspace...
      </div>
    );
  }

  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />

        {/* Admin & Office Workspace */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="orders" element={<OrdersListPage />} />
          <Route path="orders/new" element={<CreateOrderPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="dispatch" element={<DispatchPage />} />
          <Route path="tracking" element={<TrackingAdminPage />} />
          <Route path="merchants" element={<MerchantsPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="staff" element={<StaffDirectoryPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="reconciliation" element={<ReconciliationPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="activity" element={<ActivityLogPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        {/* Delivery Staff Mobile Web Interface */}
        <Route path="/staff" element={<StaffMobileLayout />}>
          <Route index element={<StaffTodayPage />} />
          <Route path="trips" element={<StaffTripsPage />} />
          <Route path="cash" element={<StaffCashPage />} />
          <Route path="profile" element={<StaffProfilePage />} />
        </Route>

        {/* Public Read-Only Browser Tracking Page */}
        <Route path="/track/:token" element={<PublicTrackingPage />} />

        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </HashRouter>
  );
}

export default App;
