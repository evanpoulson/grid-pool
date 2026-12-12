import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OperatorLoginPage } from "./pages/OperatorLoginPage";
import { OwnerLoginPage } from "./pages/OwnerLoginPage";
import { OwnerSignupPage } from "./pages/OwnerSignupPage";
import { ProfilePage } from "./pages/ProfilePage";
import { DeviceDetailPage } from "./pages/owner/DeviceDetailPage";
import { DevicesPage } from "./pages/owner/DevicesPage";
import { DispatchesPage } from "./pages/owner/DispatchesPage";
import { OwnerDashboardPage } from "./pages/owner/OwnerDashboardPage";
import { PaymentTracePage } from "./pages/owner/PaymentTracePage";
import { PaymentsPage } from "./pages/owner/PaymentsPage";
import { RegisterDevicePage } from "./pages/owner/RegisterDevicePage";
import { AddSitePage } from "./pages/owner/AddSitePage";
import { SitesPage } from "./pages/owner/SitesPage";
import { IntervalDetailPage } from "./pages/operator/IntervalDetailPage";
import { IntervalsPage } from "./pages/operator/IntervalsPage";
import { OperatorDashboardPage } from "./pages/operator/OperatorDashboardPage";
import { OperatorPaymentsPage } from "./pages/operator/OperatorPaymentsPage";
import { OperatorsPage } from "./pages/operator/OperatorsPage";
import { PortfolioDetailPage } from "./pages/operator/PortfolioDetailPage";
import { PortfoliosPage } from "./pages/operator/PortfoliosPage";
import { ReportsPage } from "./pages/operator/ReportsPage";
import { VerificationQueuePage } from "./pages/operator/VerificationQueuePage";
import { VerifyDevicePage } from "./pages/operator/VerifyDevicePage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login/owner" element={<OwnerLoginPage />} />
      <Route path="/signup/owner" element={<OwnerSignupPage />} />
      <Route path="/login/operator" element={<OperatorLoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="owner" />}>
        <Route element={<Layout />}>
          <Route path="/owner" element={<OwnerDashboardPage />} />
          <Route path="/owner/sites" element={<SitesPage />} />
          <Route path="/owner/sites/new" element={<AddSitePage />} />
          <Route path="/owner/devices" element={<DevicesPage />} />
          <Route path="/owner/devices/new" element={<RegisterDevicePage />} />
          <Route path="/owner/devices/:serial" element={<DeviceDetailPage />} />
          <Route path="/owner/dispatches" element={<DispatchesPage />} />
          <Route path="/owner/payments" element={<PaymentsPage />} />
          <Route path="/owner/payments/:paymentId" element={<PaymentTracePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="operator" />}>
        <Route element={<Layout />}>
          <Route path="/operator" element={<OperatorDashboardPage />} />
          <Route path="/operator/verifications" element={<VerificationQueuePage />} />
          <Route path="/operator/verifications/:serial" element={<VerifyDevicePage />} />
          <Route path="/operator/portfolios" element={<PortfoliosPage />} />
          <Route path="/operator/portfolios/:portfolioId" element={<PortfolioDetailPage />} />
          <Route path="/operator/intervals" element={<IntervalsPage />} />
          <Route path="/operator/intervals/:intervalId" element={<IntervalDetailPage />} />
          <Route path="/operator/payments" element={<OperatorPaymentsPage />} />
          <Route path="/operator/reports" element={<ReportsPage />} />
          <Route path="/operator/users" element={<OperatorsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
