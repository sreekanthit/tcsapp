/**
 * Routes and start-up logic.
 * Screens are lazy-loaded so the first page opens quickly.
 */
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAppDispatch, useAppSelector } from './hooks/store';
import { bootstrap } from './features/app/authSlice';
import { loadMaterials } from './features/materials/materialsSlice';
import { loadPricing } from './features/pricing/pricingSlice';
import { loadCustomers } from './features/customers/customersSlice';
import { loadProjects } from './features/projects/projectsSlice';
import { loadPlans } from './features/plan/plansSlice';
import { AppShell } from './components/layout/AppShell';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const DesignerPage = lazy(() => import('./pages/DesignerPage'));
const KitchenDesignerPage = lazy(() => import('./pages/KitchenDesignerPage'));
const DrawUnitPage = lazy(() => import('./pages/DrawUnitPage'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const MaterialsPage = lazy(() => import('./pages/MaterialsPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const QuotationsPage = lazy(() => import('./pages/QuotationsPage'));
const HousePage = lazy(() => import('./pages/HousePage'));
const ModulePage = lazy(() => import('./pages/ModulePage'));
const FloorPlanPage = lazy(() => import('./pages/FloorPlanPage'));
const PlansPage = lazy(() => import('./pages/PlansPage'));
const DesignAgentPage = lazy(() => import('./pages/DesignAgentPage'));
const SalesAgentsPage = lazy(() => import('./pages/SalesAgentsPage'));
const QuoteLayoutPage = lazy(() => import('./pages/QuoteLayoutPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const LeadsPage = lazy(() => import('./pages/LeadsPage'));
const CallsDashboardPage = lazy(() => import('./pages/CallsDashboardPage'));
const CallingSettingsPage = lazy(() => import('./pages/CallingSettingsPage'));
const OffersPage = lazy(() => import('./pages/OffersPage'));
const BillingPage = lazy(() => import('./pages/BillingPage'));
const SiteProjectsPage = lazy(() => import('./pages/SiteProjectsPage'));
const SiteProjectPage = lazy(() => import('./pages/SiteProjectPage'));
const FinancePage = lazy(() => import('./pages/FinancePage'));
const ProcurementPage = lazy(() => import('./pages/ProcurementPage'));
const TeamChatPage = lazy(() => import('./pages/TeamChatPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const LeadManagementPage = lazy(() => import('./pages/journey/LeadManagementPage'));
const QuotationBuilderPage = lazy(() => import('./pages/journey/QuotationBuilderPage'));
const FollowUpsPage = lazy(() => import('./pages/journey/FollowUpsPage'));
const ReportsPage = lazy(() => import('./pages/journey/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/journey/SettingsPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const CompanyPage = lazy(() => import('./pages/CompanyPage'));
const SubscriptionPage = lazy(() => import('./pages/SubscriptionPage'));
const PlatformPage = lazy(() => import('./pages/PlatformPage'));

export function PageLoader() {
  return (
    <Box sx={{ height: '100%', minHeight: 300, display: 'grid', placeItems: 'center' }}>
      <CircularProgress color="secondary" />
    </Box>
  );
}

/** Sends visitors to the login page until they sign in. */
function RequireAuth({ children, admin = false, platform = false }: { children: ReactNode; admin?: boolean; platform?: boolean }) {
  const user = useAppSelector((s) => s.auth.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />;
  if (platform && !user.platformAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const dispatch = useAppDispatch();
  const { status, user } = useAppSelector((s) => s.auth);

  // 1) find the server (or demo mode) and restore the session.
  useEffect(() => {
    dispatch(bootstrap());
  }, [dispatch]);

  // 2) once signed in, load catalogue, prices, customers and projects.
  useEffect(() => {
    if (status !== 'ready' || !user) return;
    dispatch(loadMaterials());
    dispatch(loadPricing());
    dispatch(loadCustomers());
    dispatch(loadProjects());
    dispatch(loadPlans());
  }, [dispatch, status, user]);

  if (status === 'booting') return <PageLoader />;

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/designer" element={<RequireAuth><DesignerPage /></RequireAuth>} />
        <Route path="/designer/:projectId" element={<RequireAuth><DesignerPage /></RequireAuth>} />
        <Route path="/kitchen" element={<RequireAuth><KitchenDesignerPage /></RequireAuth>} />
        <Route path="/kitchen/:projectId" element={<RequireAuth><KitchenDesignerPage /></RequireAuth>} />
        <Route path="/draw-unit" element={<RequireAuth><DrawUnitPage /></RequireAuth>} />
        <Route path="/plan/:customerId" element={<RequireAuth><FloorPlanPage /></RequireAuth>} />
        <Route element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/quotations" element={<QuotationsPage />} />
          <Route path="/house" element={<HousePage />} />
          <Route path="/house/:customerId" element={<HousePage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/design-agent" element={<DesignAgentPage />} />
          <Route path="/sales-agents" element={<SalesAgentsPage />} />
          <Route path="/quote-layout" element={<QuoteLayoutPage />} />
          <Route path="/modules/:module" element={<ModulePage />} />
          <Route path="/admin" element={<RequireAuth admin><AdminPage /></RequireAuth>} />
          <Route path="/leads" element={<LeadManagementPage />} />
          <Route path="/consultations" element={<LeadManagementPage stage="consultation" />} />
          <Route path="/site-visits" element={<LeadManagementPage stage="site_visit" />} />
          <Route path="/design-studio" element={<LeadManagementPage stage="office_discussion" />} />
          <Route path="/code-generator" element={<LeadManagementPage stage="design_code" />} />
          <Route path="/journey-quotations" element={<QuotationBuilderPage />} />
          <Route path="/follow-ups" element={<FollowUpsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/leads/ai" element={<LeadsPage />} />
          <Route path="/calls" element={<CallsDashboardPage />} />
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/site-projects" element={<SiteProjectsPage />} />
          <Route path="/site-projects/:id" element={<SiteProjectPage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/procurement" element={<ProcurementPage />} />
          <Route path="/team-chat" element={<TeamChatPage />} />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route path="/calling-settings" element={<RequireAuth admin><CallingSettingsPage /></RequireAuth>} />
          <Route path="/company" element={<RequireAuth admin><CompanyPage /></RequireAuth>} />
          <Route path="/subscription" element={<SubscriptionPage />} />
          <Route path="/platform" element={<RequireAuth platform><PlatformPage /></RequireAuth>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
