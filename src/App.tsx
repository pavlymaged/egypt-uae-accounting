import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicOnly, RequireApp, RequireClient, RequireCompanyChoice, RequirePendingMfa } from './auth/guards';
import { useSession, useStaff } from './auth/SessionProvider';
import { AppShell } from './layout/AppShell';
import { ChooseCompanyPage } from './pages/auth/ChooseCompanyPage';
import { ChoosePasswordPage } from './pages/auth/ChoosePasswordPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { MfaSetupPage, MfaVerifyPage } from './pages/auth/MfaPages';
import { SetPasswordPage } from './pages/auth/SetPasswordPage';
import { CompaniesListPage } from './pages/companies/CompaniesListPage';
import { CompanyFormPage } from './pages/companies/CompanyFormPage';
import { OwnerUsersPage } from './pages/companies/OwnerUsersPage';
import { AuditPage } from './pages/audit/AuditPage';
import { AssignedCompanyBooksPage } from './pages/books/AssignedCompanyBooksPage';
import { CompanyBooksPage } from './pages/books/CompanyBooksPage';
import { ClaimFormPage } from './pages/claims/engineer/ClaimFormPage';
import { MyClaimsPage } from './pages/claims/engineer/MyClaimsPage';
import { MyCustodyPage } from './pages/claims/engineer/MyCustodyPage';
import { SupportSessionsPage } from './pages/support/SupportSessionsPage';
import { CompanyHome, StaffDashboard } from './pages/HomePages';
import { NotFoundPage } from './pages/NotFoundPage';
import { PortalHome } from './pages/portal/PortalHome';
import { PortalProject } from './pages/portal/PortalProject';
import { PortalShell } from './pages/portal/PortalShell';
import { Unavailable } from './pages/portal/Unavailable';
import { ReferencePage } from './pages/reference/ReferencePage';
import { StaffEditPage } from './pages/staff/StaffEditPage';
import { StaffListPage } from './pages/staff/StaffListPage';
import { ThalathaPage } from './pages/thalatha/ThalathaPage';
import { MyWorkPage } from './pages/work/MyWorkPage';
import { PhoneLanding } from './pages/work/PhoneLanding';
import { isPlatformAdmin } from './types';

function StaffGate({ admin, children }: { admin: boolean; children: ReactNode }) {
  const staff = useStaff();
  if (!staff || isPlatformAdmin(staff.staff_role) !== admin) return <NotFoundPage />;
  return <>{children}</>;
}

function AnyStaffGate({ children }: { children: ReactNode }) {
  if (!useStaff()) return <NotFoundPage />;
  return <>{children}</>;
}

function HomeRoute() {
  const staff = useStaff();
  const { activeCompany } = useSession();
  if (staff) {
    return (
      <PhoneLanding>
        <StaffDashboard staff={staff} />
      </PhoneLanding>
    );
  }
  if (activeCompany?.role === 'site_engineer') return <Navigate to="/my-claims" replace />;
  return <CompanyHome />;
}

function useEmail(): string {
  return useSession().session?.user.email ?? '';
}

function MfaSetupRoute() {
  const email = useEmail();
  return <RequirePendingMfa>{(id) => <MfaSetupPage hasVerifiedFactor={id.hasVerifiedFactor} email={email} />}</RequirePendingMfa>;
}

function MfaVerifyRoute() {
  const email = useEmail();
  return <RequirePendingMfa>{(id) => <MfaVerifyPage hasVerifiedFactor={id.hasVerifiedFactor} email={email} />}</RequirePendingMfa>;
}

export default function App() {
  return (
    <BrowserRouter>
      <PasswordChangeGate>
        <AppRoutes />
      </PasswordChangeGate>
    </BrowserRouter>
  );
}

function PasswordChangeGate({ children }: { children: ReactNode }) {
  const { status } = useSession();
  if (status === 'mustChangePassword') return <ChoosePasswordPage />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="/set-password" element={<SetPasswordPage />} />
        <Route path="/reset-password" element={<SetPasswordPage />} />
        <Route path="/mfa/setup" element={<MfaSetupRoute />} />
        <Route path="/mfa/verify" element={<MfaVerifyRoute />} />
        <Route path="/choose-company" element={<RequireCompanyChoice><ChooseCompanyPage /></RequireCompanyChoice>} />

        {/* The client's own small app. It sits outside the staff and company routes and has none of their menus. */}
        <Route path="/portal" element={<RequireClient />}>
          <Route element={<PortalShell />}>
            <Route index element={<PortalHome />} />
            <Route path="project/:id" element={<PortalProject />} />
            <Route path="*" element={<Unavailable />} />
          </Route>
        </Route>

        <Route element={<RequireApp />}>
          <Route element={<AppShell />}>
            <Route index element={<HomeRoute />} />
            <Route path="my-work" element={<MyWorkPage />} />
            <Route path="companies" element={<StaffGate admin><CompaniesListPage mode="all" /></StaffGate>} />
            <Route path="companies/new" element={<StaffGate admin><CompanyFormPage /></StaffGate>} />
            <Route path="companies/:id" element={<StaffGate admin><CompanyFormPage /></StaffGate>} />
            <Route path="my-companies" element={<StaffGate admin={false}><CompaniesListPage mode="mine" /></StaffGate>} />
            <Route path="my-companies/:id" element={<StaffGate admin={false}><AssignedCompanyBooksPage /></StaffGate>} />
            <Route path="staff" element={<StaffGate admin><StaffListPage /></StaffGate>} />
            <Route path="staff/:id" element={<StaffGate admin><StaffEditPage /></StaffGate>} />
            <Route path="support-sessions" element={<StaffGate admin><SupportSessionsPage /></StaffGate>} />
            <Route path="reference" element={<AnyStaffGate><ReferencePage /></AnyStaffGate>} />
            <Route path="audit" element={<StaffGate admin><AuditPage mode="all" /></StaffGate>} />
            <Route path="thalatha" element={<StaffGate admin><ThalathaPage /></StaffGate>} />
            <Route path="users" element={<OwnerUsersPage />} />
            <Route path="activity" element={<AuditPage mode="company" />} />
            <Route path="projects" element={<CompanyBooksPage key="projects" section="projects" />} />
            <Route path="clients" element={<CompanyBooksPage key="clients" section="clients" />} />
            <Route path="cash-accounts" element={<CompanyBooksPage key="cash" section="cash" />} />
            <Route path="payments" element={<CompanyBooksPage key="payments" section="payments" />} />
            <Route path="expenses" element={<CompanyBooksPage key="expenses" section="expenses" />} />
            <Route path="vendors" element={<CompanyBooksPage key="vendors" section="vendors" />} />
            <Route path="quotations" element={<CompanyBooksPage key="quotations" section="quotations" />} />
            <Route path="vendor-payments" element={<CompanyBooksPage key="vendorPayments" section="vendorPayments" />} />
            <Route path="vendor-balances" element={<CompanyBooksPage key="vendorBalances" section="vendorBalances" />} />
            <Route path="transfers" element={<CompanyBooksPage key="transfers" section="transfers" />} />
            <Route path="site-claims" element={<CompanyBooksPage key="claims" section="claims" />} />
            <Route path="engineers" element={<CompanyBooksPage key="engineers" section="engineers" />} />
            <Route path="my-claims" element={<MyClaimsPage />} />
            <Route path="my-claims/:id/edit" element={<ClaimFormPage />} />
            <Route path="new-claim" element={<ClaimFormPage />} />
            <Route path="my-custody" element={<MyCustodyPage />} />
            <Route path="fee-charges" element={<CompanyBooksPage key="fees" section="fees" />} />
            <Route path="opening-balances" element={<CompanyBooksPage key="opening" section="opening" />} />
            <Route path="months" element={<CompanyBooksPage key="months" section="months" />} />
            <Route path="office" element={<CompanyBooksPage key="office" section="office" />} />
            <Route path="reports" element={<CompanyBooksPage key="reports" section="reports" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
  );
}
