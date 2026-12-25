// frontend/src/App.tsx
import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './store';
import { HelmetProvider } from 'react-helmet-async';

import HomePage from './pages/HomePage';
import AdminProtectedRoute from './components/admin/AdminProtectedRoute';
import { AdminLayout } from './components/admin/AdminLayout';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { RouteSkeleton } from './components/PageSkeletons';
import { ServerStatusBanner } from './components/ServerStatusBanner';
import { RememberLocation } from './services/returnTo';
import { PageTitle } from './services/pageTitle';

// Pages
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const OAuthCallbackPage = lazy(() => import('./pages/OAuthCallbackPage'));
const ProblemsPage = lazy(() => import('./pages/ProblemsPage'));
const ProblemPage = lazy(() => import('./pages/ProblemPage'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'));
const UserPage = lazy(() => import('./pages/UserPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const CollegeDashboard = lazy(() => import('./pages/admin/CollegeDashboard'));
const ProgramDetails = lazy(() => import('./pages/admin/ProgramDetails'));
const DiscussPage = lazy(() => import('./pages/DiscussPage'));
const DiscussionDetailPage = lazy(() => import('./pages/DiscussionDetailPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const OptOutPage = lazy(() => import('./pages/OptOutPage'));

// Contest Pages
const ContestsPage = lazy(() => import('./pages/Contests/ContestsPage'));
const ContestDetailPage = lazy(() => import('./pages/Contests/ContestDetailPage'));
const ContestProblemPage = lazy(() => import('./pages/Contests/ContestProblemPage'));
const ContestLeaderboardPage = lazy(() => import('./pages/Contests/ContestLeaderboardPage'));

// Admin Auth
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AssignProblemPage = lazy(() => import('./pages/admin/program/AssignProblemPage'));
const EODReportPage = lazy(() => import('./pages/admin/reports/EODReportPage'));
const CollegeDashboardPage = lazy(() => import('./pages/admin/college/CollegeDashboardPage'));

const AdminSubscriptionsPage = lazy(() => import('./pages/admin/AdminSubscriptionsPage'));
const AdminProblemsPage = lazy(() => import('./pages/admin/AdminProblemsPage'));
const AdminContestPage = lazy(() => import('./pages/admin/AdminContestPage'));

// Legal Pages
const TermsPage = lazy(() => import('./pages/Legal/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/Legal/PrivacyPage'));
const CodeOfConductPage = lazy(() => import('./pages/Legal/CodeOfConductPage'));
const LicensePage = lazy(() => import('./pages/Legal/LicensePage'));

// Support Pages
const HelpPage = lazy(() => import('./pages/Support/HelpPage'));
const ContactPage = lazy(() => import('./pages/Support/ContactPage'));
const ReportPage = lazy(() => import('./pages/Support/ReportPage'));
const FeatureRequestPage = lazy(() => import('./pages/Support/FeatureRequestPage'));
const SupportUsPage = lazy(() => import('./pages/Support/SupportUsPage'));

// Resources Pages
const DocsPage = lazy(() => import('./pages/Resources/DocsPage'));

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace state={{ signInRequired: true }} />;
};

const PageBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>
);

function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <ScrollToTop />
        <RememberLocation />
        <PageTitle />
        <div className="min-h-screen bg-background flex flex-col">
          <Toaster
            position="bottom-left" // clear of the navigation bar and the Run and Submit buttons
            toastOptions={{
              duration: 3000,
              style: {
                background: '#ffffff',
                color: '#000000',
                border: '1px solid #FFB22C',
              },
              success: {
                iconTheme: {
                  primary: '#22C55E',
                  secondary: '#fff',
                },
              },
              error: {
                iconTheme: {
                  primary: '#EF4444',
                  secondary: '#fff',
                },
              },
            }}
          />

          <ServerStatusBanner />
          <PageBoundary>
          <Suspense fallback={<RouteSkeleton />}>
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/opt-out/:token" element={<OptOutPage />} />
            <Route path="/auth/callback" element={<OAuthCallbackPage />} />

            {/* Admin Public Route */}
            <Route path="/admin/login" element={<AdminLoginPage />} />

            <Route
              path="/"
              element={
                <>
                  <Navbar />
                  <HomePage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/problems"
              element={
                <>
                  <Navbar />
                  <ProblemsPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/problems/:slug"
              element={
                <>
                  <Navbar />
                  <ProblemPage />
                </>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <>
                  <Navbar />
                  <LeaderboardPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/discuss"
              element={
                <>
                  <Navbar />
                  <DiscussPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/discuss/:id"
              element={
                <>
                  <Navbar />
                  <DiscussionDetailPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <Navbar />
                  <ProfilePage />
                  <Footer />
                </PrivateRoute>
              }
            />

            <Route path="/users/:username" element={<><Navbar /><UserPage /><Footer /></>} />

            {/* Contest Routes */}
            <Route
              path="/contests"
              element={
                <>
                  <Navbar />
                  <ContestsPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/contests/:slug"
              element={
                <>
                  <Navbar />
                  <ContestDetailPage />
                  <Footer />
                </>
              }
            />
            <Route
              path="/contests/:slug/problem/:order"
              element={
                <PrivateRoute>
                  <Navbar />
                  <ContestProblemPage />
                </PrivateRoute>
              }
            />
            <Route
              path="/contests/:slug/leaderboard"
              element={
                <>
                  <Navbar />
                  <ContestLeaderboardPage />
                  <Footer />
                </>
              }
            />

            {/* Footer Pages */}
            <Route
              path="/about"
              element={
                <>
                  <Navbar />
                  <AboutPage />
                  <Footer />
                </>
              }
            />

            {/* Legal */}
            <Route path="/terms" element={<><Navbar /><TermsPage /><Footer /></>} />
            <Route path="/privacy" element={<><Navbar /><PrivacyPage /><Footer /></>} />
            <Route path="/code-of-conduct" element={<><Navbar /><CodeOfConductPage /><Footer /></>} />
            <Route path="/license" element={<><Navbar /><LicensePage /><Footer /></>} />

            {/* Support */}
            <Route path="/help" element={<><Navbar /><HelpPage /><Footer /></>} />
            <Route path="/contact" element={<><Navbar /><ContactPage /><Footer /></>} />
            <Route path="/report" element={<><Navbar /><ReportPage /><Footer /></>} />
            <Route path="/feature-request" element={<><Navbar /><FeatureRequestPage /><Footer /></>} />
            <Route path="/support-us" element={<><Navbar /><SupportUsPage /><Footer /></>} />

            {/* Resources */}
            <Route path="/docs" element={<><Navbar /><DocsPage /><Footer /></>} />

            {/* Admin Protected Routes */}
            <Route
              path="/admin"
              element={
                <AdminProtectedRoute>
                  <AdminLayout />
                </AdminProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="programs" element={<CollegeDashboard />} />
              <Route path="programs/:id" element={<ProgramDetails />} />
              <Route path="program/assign" element={<AssignProblemPage />} />
              <Route path="reports/eod" element={<EODReportPage />} />
              <Route path="college/:collegeId" element={<CollegeDashboardPage />} />
              <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
              <Route path="contests" element={<AdminContestPage />} />
              <Route path="problems" element={<AdminProblemsPage />} />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>

            <Route path="*" element={<><Navbar /><NotFoundPage /><Footer /></>} />
          </Routes>
          </Suspense>
          </PageBoundary>
        </div>
      </BrowserRouter>
    </HelmetProvider>
  );
}

export default App;

