import { lazy, Suspense, type ReactNode } from 'react'
import { Outlet, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { AuthLayout } from './components/layout/AuthLayout'
import { PublicLayout } from './components/layout/PublicLayout'
import { RequireAuth } from './components/layout/RequireAuth'
import { RequireRole } from './components/layout/RequireRole'
import { ADMIN_ROLES, DONOR_ROLES, OWNER_ROLES } from './lib/navigation'
import { OPERATIONS_ROLES } from './lib/operations'

const HomePage = lazy(() =>
  import('./pages/public/HomePage').then((m) => ({ default: m.HomePage })),
)
const HowItWorksPage = lazy(() =>
  import('./pages/public/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })),
)
const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage })),
)
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage })),
)
const NotFoundPage = lazy(() =>
  import('./pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
)
const LoginPage = lazy(() =>
  import('./pages/public/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const SignupPage = lazy(() =>
  import('./pages/public/SignupPage').then((m) => ({ default: m.SignupPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('./pages/public/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const VerifyEmailPage = lazy(() =>
  import('./pages/public/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
)
const ResetPasswordPage = lazy(() =>
  import('./pages/public/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
)

const DashboardPage = lazy(() =>
  import('./pages/app/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const DonatePage = lazy(() =>
  import('./pages/app/DonatePage').then((m) => ({ default: m.DonatePage })),
)
const DonationConfirmationPage = lazy(() =>
  import('./pages/app/DonationConfirmationPage').then((m) => ({
    default: m.DonationConfirmationPage,
  })),
)
const DonationDetailsPage = lazy(() =>
  import('./pages/app/DonationDetailsPage').then((m) => ({ default: m.DonationDetailsPage })),
)
const MyDonationsPage = lazy(() =>
  import('./pages/app/MyDonationsPage').then((m) => ({ default: m.MyDonationsPage })),
)
const OperationsPage = lazy(() =>
  import('./pages/app/OperationsPage').then((m) => ({ default: m.OperationsPage })),
)
const MessagesPage = lazy(() =>
  import('./pages/app/MessagesPage').then((m) => ({ default: m.MessagesPage })),
)
const RolesPage = lazy(() =>
  import('./pages/app/RolesPage').then((m) => ({ default: m.RolesPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/app/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Loading">
      <span className="size-6 animate-spin rounded-full border-2 border-zinc-300 border-t-brand-700" />
    </div>
  )
}

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Page><HomePage /></Page>} />
        <Route path="how-it-works" element={<Page><HowItWorksPage /></Page>} />
        <Route path="about" element={<Page><AboutPage /></Page>} />
        <Route path="contact" element={<Page><ContactPage /></Page>} />
        <Route path="*" element={<Page><NotFoundPage /></Page>} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="login" element={<Page><LoginPage /></Page>} />
        <Route path="signup" element={<Page><SignupPage /></Page>} />
        <Route path="forgot-password" element={<Page><ForgotPasswordPage /></Page>} />
        <Route path="reset-password" element={<Page><ResetPasswordPage /></Page>} />
        <Route path="verify-email" element={<Page><VerifyEmailPage /></Page>} />
      </Route>

      <Route
        path="app"
        element={
          <RequireAuth>
            <AppShell>
              <Outlet />
            </AppShell>
          </RequireAuth>
        }
      >
        <Route index element={<Page><DashboardPage /></Page>} />
        {/* Donor-only screens: everyone else is sent to their own dashboard. (The backend enforces roles too.) */}
        <Route path="donate" element={<RequireRole roles={DONOR_ROLES}><Page><DonatePage /></Page></RequireRole>} />
        <Route
          path="donate/confirmation/:id"
          element={<RequireRole roles={DONOR_ROLES}><Page><DonationConfirmationPage /></Page></RequireRole>}
        />
        <Route path="donations" element={<RequireRole roles={DONOR_ROLES}><Page><MyDonationsPage /></Page></RequireRole>} />
        <Route path="donations/:id" element={<Page><DonationDetailsPage /></Page>} />
        <Route
          path="operations"
          element={
            <RequireRole roles={OPERATIONS_ROLES}>
              <Page><OperationsPage /></Page>
            </RequireRole>
          }
        />
        <Route
          path="messages"
          element={
            <RequireRole roles={ADMIN_ROLES}>
              <Page><MessagesPage /></Page>
            </RequireRole>
          }
        />
        <Route
          path="roles"
          element={
            <RequireRole roles={OWNER_ROLES}>
              <Page><RolesPage /></Page>
            </RequireRole>
          }
        />
        <Route path="profile" element={<Page><ProfilePage /></Page>} />
      </Route>
    </Routes>
  )
}
