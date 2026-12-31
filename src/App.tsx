import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ActivityProvider } from "@/context/ActivityContext";
import { BalanceProvider } from "@/context/BalanceContext";
import Landing from "./pages/Landing";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import ActivityInfo from "./pages/dashboard/ActivityInfo";
import TermsConditions from "./pages/dashboard/TermsConditions";
import FAQ from "./pages/dashboard/FAQ";
import DashboardLayout from "./components/DashboardLayout";
import DashboardHome from "./pages/dashboard/DashboardHome";
import TaskSubmission from "./pages/dashboard/TaskSubmission";
import Records from "./pages/dashboard/Records";
import Profile from "./pages/dashboard/Profile";
import Notifications from "./pages/dashboard/Notifications";
import Wallet from "./pages/dashboard/Wallet";
import About from "./pages/About";
import Certificate from "./pages/dashboard/Certificate";
import DailyEvents from "./pages/dashboard/DailyEvents";
import CustomerService from "./pages/CustomerService";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import NotFound from "./pages/NotFound";
import PageTitle from "./components/PageTitle";
import { isAdminRole } from "@/lib/adminAccess";

// Lazy-load admin pages — only downloaded when an admin navigates there
const AdminLayout = lazy(() => import("./components/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const TaskAssignment = lazy(() => import("./pages/admin/TaskAssignment"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const Payments = lazy(() => import("./pages/admin/Payments"));
const Training = lazy(() => import("./pages/admin/Training"));
const ManageAdmins = lazy(() => import("./pages/admin/ManageAdmins"));
const PlatformSettings = lazy(() => import("./pages/admin/PlatformSettings"));
const LiveChat = lazy(() => import("./pages/admin/LiveChat"));
const Announcements = lazy(() => import("./pages/admin/Announcements"));
const ProductWarehouse = lazy(() => import("./pages/admin/ProductWarehouse"));
const Upgrades = lazy(() => import("./pages/admin/Upgrades"));
const LandingImages = lazy(() => import("./pages/admin/LandingImages"));
const LeadershipPhotos = lazy(() => import("./pages/admin/LeadershipPhotos"));

const AdminSpinner = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
  </div>
);

const queryClient = new QueryClient();

// Keep app startup light; pages fetch their own data when needed
function DataLoader({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function ProtectedRoute({ children, requiredRole }: { children: React.ReactNode; requiredRole?: 'admin' | 'user' }) {
  const { isAuthenticated, user, isLoading, impersonating } = useAuth();
  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  if (!isAuthenticated) return <Navigate to="/signin" replace />;
  const isAdmin = isAdminRole(user?.role);
  if (requiredRole === 'admin' && !isAdmin) return <Navigate to="/dashboard" replace />;
  if (requiredRole === 'user' && isAdmin && !impersonating) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

const App = () => {

  return (
    <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <ActivityProvider>
        <DataLoader>
        <HashRouter>
          <PageTitle />
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<SignIn />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/about" element={<About />} />
            <Route path="/customer-service" element={<CustomerService />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/dashboard" element={<ProtectedRoute requiredRole="user"><BalanceProvider><DashboardLayout /></BalanceProvider></ProtectedRoute>}>
              <Route index element={<DashboardHome />} />
              <Route path="submit" element={<TaskSubmission />} />
              <Route path="records" element={<Records />} />
              <Route path="wallet" element={<Wallet />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<Profile />} />
              <Route path="activity" element={<Navigate to="/dashboard/activities" replace />} />
              <Route path="activities" element={<ActivityInfo />} />
              <Route path="terms" element={<TermsConditions />} />
              <Route path="faq" element={<FAQ />} />
              <Route path="about" element={<About />} />
              <Route path="certificate" element={<Certificate />} />
              <Route path="daily-events" element={<DailyEvents />} />
            </Route>
            <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><Suspense fallback={<AdminSpinner />}><AdminLayout /></Suspense></ProtectedRoute>}>
              <Route index element={<Suspense fallback={<AdminSpinner />}><AdminDashboard /></Suspense>} />
              <Route path="tasks" element={<Suspense fallback={<AdminSpinner />}><TaskAssignment /></Suspense>} />
              <Route path="users" element={<Suspense fallback={<AdminSpinner />}><AdminUsers /></Suspense>} />
              <Route path="training" element={<Suspense fallback={<AdminSpinner />}><Training /></Suspense>} />
              <Route path="payments" element={<Suspense fallback={<AdminSpinner />}><Payments /></Suspense>} />
              <Route path="admins" element={<Suspense fallback={<AdminSpinner />}><ManageAdmins /></Suspense>} />
              <Route path="settings" element={<Suspense fallback={<AdminSpinner />}><PlatformSettings /></Suspense>} />
              <Route path="chat" element={<Suspense fallback={<AdminSpinner />}><LiveChat /></Suspense>} />
              <Route path="live-chat" element={<Navigate to="/admin/chat" replace />} />
              <Route path="announcements" element={<Suspense fallback={<AdminSpinner />}><Announcements /></Suspense>} />
              <Route path="warehouse" element={<Suspense fallback={<AdminSpinner />}><ProductWarehouse /></Suspense>} />
              <Route path="upgrades" element={<Suspense fallback={<AdminSpinner />}><Upgrades /></Suspense>} />
              <Route path="landing-images" element={<Navigate to="/admin/settings" replace />} />
              <Route path="leadership-photos" element={<Suspense fallback={<AdminSpinner />}><LeadershipPhotos /></Suspense>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </HashRouter>
        </DataLoader>
        </ActivityProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
  );
};

export default App;
