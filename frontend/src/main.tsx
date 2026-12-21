import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './index.css';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssessmentHistoryPage } from './pages/AssessmentHistoryPage';
import { AssessmentResultsPage } from './pages/AssessmentResultsPage';
import { InteractiveMapPage } from './pages/InteractiveMapPage';
import { LoginPage } from './pages/LoginPage';
import { VerifyOtpPage } from './pages/VerifyOtpPage';
import { ModelInfoPage } from './pages/ModelInfoPage';
import { NewAssessmentPage } from './pages/NewAssessmentPage';
import { OverviewDashboardPage } from './pages/OverviewDashboardPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function RequireAuth() {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8F7] text-[#174A73]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#EAF4FC] border-t-[#2563A6]" />
        <p className="mt-3 text-xs font-semibold text-[#718078]">
          Verifying workspace session…
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <AppShell />;
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify-otp" element={<VerifyOtpPage />} />
            <Route element={<RequireAuth />}>
              <Route path="/" element={<OverviewDashboardPage />} />
              <Route path="/assessments/new" element={<NewAssessmentPage />} />
              <Route path="/results" element={<AssessmentResultsPage />} />
              <Route path="/results/:assessmentId" element={<AssessmentResultsPage />} />
              <Route path="/map" element={<InteractiveMapPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/history" element={<AssessmentHistoryPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/models" element={<ModelInfoPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
