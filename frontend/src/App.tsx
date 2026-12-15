import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/shared/AppLayout";
import { LoadingState } from "@/components/shared/LoadingState";
import { ToastProvider } from "@/components/ui/toast";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";

const AnalyticsPage = lazy(() =>
  import("@/pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage }))
);
const ApprovalCenterPage = lazy(() =>
  import("@/pages/ApprovalCenterPage").then((m) => ({ default: m.ApprovalCenterPage }))
);
const BillingProfilePage = lazy(() =>
  import("@/pages/BillingProfilePage").then((m) => ({ default: m.BillingProfilePage }))
);
const BrandWorkspacePage = lazy(() =>
  import("@/pages/BrandWorkspacePage").then((m) => ({ default: m.BrandWorkspacePage }))
);
const ContentLibraryPage = lazy(() =>
  import("@/pages/ContentLibraryPage").then((m) => ({ default: m.ContentLibraryPage }))
);
const ContentStudioPage = lazy(() =>
  import("@/pages/ContentStudioPage").then((m) => ({ default: m.ContentStudioPage }))
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const LandingPage = lazy(() =>
  import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const MediaLibraryPage = lazy(() =>
  import("@/pages/MediaLibraryPage").then((m) => ({ default: m.MediaLibraryPage }))
);
const OnboardingPage = lazy(() =>
  import("@/pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const PublishingCalendarPage = lazy(() =>
  import("@/pages/PublishingCalendarPage").then((m) => ({ default: m.PublishingCalendarPage }))
);
const PublishingHistoryPage = lazy(() =>
  import("@/pages/PublishingHistoryPage").then((m) => ({ default: m.PublishingHistoryPage }))
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);
const SignUpPage = lazy(() =>
  import("@/pages/SignUpPage").then((m) => ({ default: m.SignUpPage }))
);
const SocialConnectionsPage = lazy(() =>
  import("@/pages/SocialConnectionsPage").then((m) => ({ default: m.SocialConnectionsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <LoadingState label="Loading view..." />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <LoadingState label="Verifying your Postora session..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <LoadingState label="Loading Postora AI..." />
      </div>
    );
  }
  if (user) {
    return <Navigate to={user.onboardingCompleted ? "/dashboard" : "/onboarding"} replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route
                      path="/login"
                      element={
                        <PublicOnlyRoute>
                          <LoginPage />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route
                      path="/signup"
                      element={
                        <PublicOnlyRoute>
                          <SignUpPage />
                        </PublicOnlyRoute>
                      }
                    />
                    <Route
                      path="/onboarding"
                      element={
                        <ProtectedRoute>
                          <OnboardingPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      element={
                        <ProtectedRoute>
                          <AppLayout />
                        </ProtectedRoute>
                      }
                    >
                      <Route path="/dashboard" element={<DashboardPage />} />
                      <Route path="/brand" element={<BrandWorkspacePage />} />
                      <Route path="/studio" element={<ContentStudioPage />} />
                      <Route path="/library" element={<ContentLibraryPage />} />
                      <Route path="/media" element={<MediaLibraryPage />} />
                      <Route path="/approvals" element={<ApprovalCenterPage />} />
                      <Route path="/calendar" element={<PublishingCalendarPage />} />
                      <Route path="/history" element={<PublishingHistoryPage />} />
                      <Route path="/analytics" element={<AnalyticsPage />} />
                      <Route path="/connections" element={<SocialConnectionsPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                      <Route path="/billing" element={<BillingProfilePage />} />
                    </Route>
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
