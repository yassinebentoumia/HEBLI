// ============================================================
// HEBLI – Ultra Luxury Smart Coffee Management Platform
// Main Application Entry Point
// ============================================================

import { HashRouter, Routes, Route, Navigate } from "react-router-dom";
import { AppProvider } from "@/contexts/AppContext";
import { I18nProvider } from "@/i18n/I18nProvider";
import { MotionConfig } from "framer-motion";
import AccessGate from "@/components/AccessGate";
import RequireAuth from "@/components/RequireAuth";

// Lazy-loaded pages
import { lazy, Suspense } from "react";

const Landing = lazy(() => import("@/pages/client/Landing"));
const Menu = lazy(() => import("@/pages/client/Menu"));
const TrackOrder = lazy(() => import("@/pages/client/TrackOrder"));
const Support = lazy(() => import("@/pages/client/Support"));
const StaffLogin = lazy(() => import("@/pages/staff/Login"));
const BaristaDashboard = lazy(() => import("@/pages/staff/BaristaDashboard"));
const CashierDashboard = lazy(() => import("@/pages/staff/CashierDashboard"));
const OwnerDashboard = lazy(() => import("@/pages/staff/OwnerDashboard"));
const CreateInvoice = lazy(() => import("@/pages/staff/CreateInvoice"));
const ShiftReport = lazy(() => import("@/pages/staff/ShiftReport"));

function PageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#15110F]">
      <div className="flex flex-col items-center gap-4">
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-1.5 rounded-full bg-gradient-to-r from-[#EDAB70] to-[#E69455] animate-pulse"
              style={{
                width: "24px",
                animationDelay: `${i * 0.15}s`,
              }}
            />
          ))}
        </div>
        <span className="text-xs tracking-[0.2em] text-white/30 uppercase">
          Loading
        </span>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <I18nProvider>
        <AppProvider>
          <MotionConfig reducedMotion="user">
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Client Portal — gated by café Wi-Fi lock */}
                <Route
                  path="/"
                  element={
                    <AccessGate>
                      <Landing />
                    </AccessGate>
                  }
                />
                <Route
                  path="/client/menu"
                  element={
                    <AccessGate>
                      <Menu />
                    </AccessGate>
                  }
                />
                <Route
                  path="/client/track"
                  element={
                    <AccessGate>
                      <TrackOrder />
                    </AccessGate>
                  }
                />
                <Route
                  path="/client/support"
                  element={
                    <AccessGate>
                      <Support />
                    </AccessGate>
                  }
                />

                {/* Staff Portal — protected. Direct URL access requires login;
                  /owner additionally requires the Administrator role. */}
                <Route path="/staff" element={<StaffLogin />} />
                <Route
                  path="/barista"
                  element={
                    <RequireAuth>
                      <BaristaDashboard />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/cashier"
                  element={
                    <RequireAuth>
                      <CashierDashboard />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/cashier/invoice"
                  element={
                    <RequireAuth>
                      <CreateInvoice />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/owner"
                  element={
                    <RequireAuth role="Administrator">
                      <OwnerDashboard />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <RequireAuth role="Administrator">
                      <ShiftReport />
                    </RequireAuth>
                  }
                />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </MotionConfig>
        </AppProvider>
      </I18nProvider>
    </HashRouter>
  );
}
