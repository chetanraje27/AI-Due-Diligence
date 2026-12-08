import { useEffect, useState, useCallback, lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuthStore } from "@/store/analysisStore";
import SplashScreen from "@/components/SplashScreen";
import OceanBackground from "@/components/ocean/OceanBackground";
import ProjectLayout from "@/components/layout/ProjectLayout";
import { PageLoading } from "@/components/ui/PageLoader";

// Auth pages — lazy loaded
const SignInPage = lazy(() => import("./pages/SignInPage"));
const SignUpPage = lazy(() => import("./pages/SignUpPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const VerifyPendingPage = lazy(() => import("./pages/VerifyPendingPage"));

// App pages — lazy loaded
const RoleSelectPage = lazy(() => import("./pages/RoleSelectPage"));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const RequestsPage = lazy(() => import("./pages/RequestsPage"));
const DataRoomPage = lazy(() => import("./pages/DataRoomPage"));
const UploadPage2 = lazy(() => import("./pages/UploadPage2"));
const AuditPage = lazy(() => import("./pages/AuditPage"));
const PlanningPage = lazy(() => import("./pages/PlanningPage"));
const AuditTrailPage = lazy(() => import("./pages/AuditTrailPage"));
const FinancePage = lazy(() => import("./pages/FinancePage"));
const KnowledgePage = lazy(() => import("./pages/KnowledgePage"));
const InsightsPage = lazy(() => import("./pages/InsightsPage"));
const TeamPage = lazy(() => import("./pages/TeamPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
import CookieConsent from "./components/ui/CookieConsent";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,      // 5 min — don't refetch if data is less than 5 min old
      gcTime: 10 * 60 * 1000,         // 10 min — keep unused data in cache for 10 min
      refetchOnWindowFocus: false,     // Don't refetch when user tabs back
      retry: 1,                       // Only retry once on failure
    },
  },
});

function RequireAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const userLoaded = useAuthStore((s) => s.userLoaded);
  if (!isAuthenticated) return <Navigate to="/signin" />;
  // Wait for user data to load before checking verification
  if (!userLoaded) return null;
  if (user?.is_verified === false) return <Navigate to="/verify-pending" />;
  return <>{children}</>;
}

function RequireAuthAndPerspective({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const userLoaded = useAuthStore((s) => s.userLoaded);
  if (!isAuthenticated) return <Navigate to="/signin" />;
  // Wait for user data to load before checking perspective
  if (!userLoaded) return null;
  if (user?.is_verified === false) return <Navigate to="/verify-pending" />;
  if (!user?.perspective) return <Navigate to="/role" />;
  return <>{children}</>;
}

function WithProjectLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth><ProjectLayout>{children}</ProjectLayout></RequireAuth>;
}

function AppInner() {
  const { loadUser } = useAuthStore();
  // Skip splash on repeat visits within this browser session
  const [showSplash, setShowSplash] = useState(() => !sessionStorage.getItem('aidd_splash_done'));
  const handleSplashDone = useCallback(() => {
    setShowSplash(false);
    sessionStorage.setItem('aidd_splash_done', '1');
  }, []);

  useEffect(() => {
    loadUser();
    const saved = localStorage.getItem('aidd_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    document.documentElement.style.colorScheme = saved;
  }, []);

  return (
    <>
      {showSplash && <SplashScreen onComplete={handleSplashDone} />}
      <OceanBackground />
      <BrowserRouter>
        <Suspense fallback={<PageLoading text="" />}>
        <Routes>
          {/* Auth */}
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/verify-pending" element={<VerifyPendingPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Role + Projects + Knowledge */}
          <Route path="/role" element={<RequireAuth><RoleSelectPage /></RequireAuth>} />
          <Route path="/knowledge" element={<RequireAuth><KnowledgePage /></RequireAuth>} />
          <Route path="/insights" element={<RequireAuth><InsightsPage /></RequireAuth>} />
          <Route path="/projects" element={<RequireAuthAndPerspective><ProjectsPage /></RequireAuthAndPerspective>} />

          {/* Project pages (with nav sidebar) */}
          <Route path="/dashboard" element={<WithProjectLayout><DashboardPage /></WithProjectLayout>} />
          <Route path="/requests" element={<WithProjectLayout><RequestsPage /></WithProjectLayout>} />
          <Route path="/dataroom" element={<WithProjectLayout><DataRoomPage /></WithProjectLayout>} />
          <Route path="/planning" element={<WithProjectLayout><PlanningPage /></WithProjectLayout>} />
          <Route path="/audit" element={<WithProjectLayout><AuditPage /></WithProjectLayout>} />
          <Route path="/finance" element={<WithProjectLayout><FinancePage /></WithProjectLayout>} />
          <Route path="/activity" element={<WithProjectLayout><AuditTrailPage /></WithProjectLayout>} />
          <Route path="/upload" element={<WithProjectLayout><UploadPage2 /></WithProjectLayout>} />
          <Route path="/team" element={<WithProjectLayout><TeamPage /></WithProjectLayout>} />

          <Route path="/privacy" element={<PrivacyPage />} />

          {/* Default + 404 */}
          <Route path="/" element={<RequireAuth><Navigate to="/projects" /></RequireAuth>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AppInner />
      <CookieConsent />
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
