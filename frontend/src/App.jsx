import { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './middleware/ProtectedRoute';
import RouteLoadingBar from './components/RouteLoadingBar';

// The landing page and auth pages are the very first thing anyone sees —
// keep these eager so they don't themselves wait on a lazy-chunk round trip.
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import VerifyOtp from './pages/VerifyOtp';
import ResetPassword from './pages/ResetPassword';
import CheckEmail from './pages/CheckEmail';
import EmailVerified from './pages/EmailVerified';

// Every contributor lands here immediately after login — kept eager (its
// heavy dependency, recharts, is isolated behind its own lazy chunk inside
// the page instead, see ContributorDashboard.jsx) so the Suspense "Loading…"
// fallback never flashes on the page a contributor sees most.
import ContributorDashboard from './pages/ContributorDashboard';


// Everything past login is role-gated and mutually exclusive per session
// (a customer never loads admin code, an admin never loads contributor
// code, etc.) — route-level code-splitting means each visitor only ever
// downloads the JS for the area they actually use, instead of one bundle
// containing all three portals. Pure build-output change: same components,
// same props, same behavior once loaded.
const SearchResultsPage = lazy(() => import('./pages/SearchResultsPage'));
const PricingPage = lazy(() => import('./pages/PricingPage'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const AllCategoriesPage = lazy(() => import('./pages/AllCategoriesPage'));
const VideoCategoriesPage = lazy(() => import('./pages/VideoCategoriesPage'));
const PhotoDetailPage = lazy(() => import('./pages/PhotoDetailPage'));
const ContributorProfilePage = lazy(() => import('./pages/ContributorProfilePage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const ContributorOnboarding = lazy(() => import('./pages/ContributorOnboarding'));
const ContributorAccountSettings = lazy(() => import('./pages/ContributorAccountSettings'));
const ContributorEarningsPage = lazy(() => import('./pages/ContributorEarningsPage'));
const ContributorLevelsPage = lazy(() => import('./pages/ContributorLevelsPage'));
const ContributorReferrals = lazy(() => import('./pages/ContributorReferrals'));
const ContributorPublicProfile = lazy(() => import('./pages/ContributorPublicProfile'));
const ContributorTaxCenter = lazy(() => import('./pages/ContributorTaxCenter'));
const ContributorPortfolio = lazy(() => import('./pages/ContributorPortfolio'));
const ContributorCatalogManager = lazy(() => import('./pages/ContributorCatalogManager'));
const ContributorReleases = lazy(() => import('./pages/ContributorReleases'));
const ContributorLegalForms = lazy(() => import('./pages/ContributorLegalForms'));
const ContributorSupportCenter = lazy(() => import('./pages/ContributorSupportCenter'));
const ContributorCollections = lazy(() => import('./pages/ContributorCollections'));
const ContributorContentDetail = lazy(() => import('./pages/ContributorContentDetail'));
const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard'));
const CustomerFavorites = lazy(() => import('./pages/CustomerFavorites'));
const CustomerImageDetail = lazy(() => import('./pages/CustomerImageDetail'));
const CustomerContributorProfile = lazy(() => import('./pages/CustomerContributorProfile'));
const PlansPage = lazy(() => import('./pages/PlansPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderStatusPage = lazy(() => import('./pages/OrderStatusPage'));
const FreeDownloadPage = lazy(() => import('./pages/FreeDownloadPage'));
const MyOrdersPage = lazy(() => import('./pages/MyOrdersPage'));
const DownloadHistoryPage = lazy(() => import('./pages/DownloadHistoryPage'));
const AdminDownloadsPage = lazy(() => import('./pages/AdminDownloadsPage'));
const AdminOrdersPage = lazy(() => import('./pages/AdminOrdersPage'));
const AdminContentPage = lazy(() => import('./pages/AdminContentPage'));
const AdminNotificationsPage = lazy(() => import('./pages/AdminNotificationsPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminUserProfilePage = lazy(() => import('./pages/AdminUserProfilePage'));
const AdminPlansPage = lazy(() => import('./pages/AdminPlansPage'));
const AdminContributorLevelsPage = lazy(() => import('./pages/AdminContributorLevelsPage'));
const AdminCategoriesPage = lazy(() => import('./pages/AdminCategoriesPage'));
const AdminDashboardPostsPage = lazy(() => import('./pages/AdminDashboardPostsPage'));

function App() {
  return (
    <AuthProvider>
      <Router>
        <Suspense fallback={<RouteLoadingBar />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/category/:category" element={<CategoryPage />} />
            <Route path="/categories" element={<AllCategoriesPage />} />
            <Route path="/categories/video" element={<VideoCategoriesPage />} />
            <Route path="/categories/:type" element={<AllCategoriesPage />} />
            <Route path="/photo/:id" element={<PhotoDetailPage />} />
            <Route path="/contributors/:contributorId" element={<ContributorProfilePage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/verify-otp" element={<VerifyOtp />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/check-email" element={<CheckEmail />} />
            <Route path="/email-verified" element={<EmailVerified />} />

            <Route path="/admin/dashboard" element={<ProtectedRoute needRole="admin"><AdminDashboard /></ProtectedRoute>} />
            <Route path="/contributor/onboarding" element={<ProtectedRoute needRole="contributor"><ContributorOnboarding /></ProtectedRoute>} />
            <Route path="/contributor/dashboard" element={<ProtectedRoute needRole="contributor"><ContributorDashboard /></ProtectedRoute>} />
            <Route path="/contributor/settings" element={<ProtectedRoute needRole="contributor"><ContributorAccountSettings /></ProtectedRoute>} />
            <Route path="/contributor/earnings" element={<ProtectedRoute needRole="contributor"><ContributorEarningsPage /></ProtectedRoute>} />
            <Route path="/contributor/levels" element={<ProtectedRoute needRole="contributor"><ContributorLevelsPage /></ProtectedRoute>} />
            <Route path="/contributor/referrals" element={<ProtectedRoute needRole="contributor"><ContributorReferrals /></ProtectedRoute>} />
            <Route path="/contributor/public-profile" element={<ProtectedRoute needRole="contributor"><ContributorPublicProfile /></ProtectedRoute>} />
            <Route path="/contributor/tax-center" element={<ProtectedRoute needRole="contributor"><ContributorTaxCenter /></ProtectedRoute>} />
            <Route path="/contributor/portfolio" element={<ProtectedRoute needRole="contributor"><ContributorPortfolio /></ProtectedRoute>} />
            {/* Old dedicated pages — now just the portfolio page with a tab pre-selected (see ContributorSidebar's PORTFOLIO_ROUTES). Kept as redirects so any existing links/bookmarks still land somewhere sensible. */}
            <Route path="/contributor/submit" element={<Navigate to="/contributor/portfolio" replace />} />
            <Route path="/contributor/saved" element={<Navigate to="/contributor/portfolio?tab=Saved+content" replace />} />
            <Route path="/contributor/pending" element={<Navigate to="/contributor/portfolio?tab=Pending" replace />} />
            <Route path="/contributor/reviewed" element={<Navigate to="/contributor/portfolio?tab=Recently+reviewed" replace />} />
            <Route path="/contributor/catalog" element={<ProtectedRoute needRole="contributor"><ContributorCatalogManager /></ProtectedRoute>} />
            <Route path="/contributor/releases" element={<ProtectedRoute needRole="contributor"><ContributorReleases /></ProtectedRoute>} />
            <Route path="/contributor/legal-forms" element={<ProtectedRoute needRole="contributor"><ContributorLegalForms /></ProtectedRoute>} />
            <Route path="/contributor/support" element={<ProtectedRoute needRole="contributor"><ContributorSupportCenter /></ProtectedRoute>} />
            <Route path="/contributor/collections" element={<ProtectedRoute needRole="contributor"><ContributorCollections /></ProtectedRoute>} />
            <Route path="/contributor/content/:imageId" element={<ProtectedRoute needRole="contributor"><ContributorContentDetail /></ProtectedRoute>} />
            <Route path="/customer/dashboard" element={<ProtectedRoute needRole="customer"><CustomerDashboard /></ProtectedRoute>} />
            <Route path="/customer/favorites" element={<ProtectedRoute needRole="customer"><CustomerFavorites /></ProtectedRoute>} />
            <Route path="/customer/images/:imageId" element={<ProtectedRoute needRole="customer"><CustomerImageDetail /></ProtectedRoute>} />
            <Route path="/customer/contributors/:contributorId" element={<ProtectedRoute needRole="customer"><CustomerContributorProfile /></ProtectedRoute>} />
            <Route path="/customer/plans/:imageId" element={<ProtectedRoute needRole="customer"><PlansPage /></ProtectedRoute>} />
            <Route path="/customer/checkout/:imageId/:planId" element={<ProtectedRoute needRole="customer"><CheckoutPage /></ProtectedRoute>} />
            <Route path="/customer/orders/:orderId/status" element={<ProtectedRoute needRole="customer"><OrderStatusPage /></ProtectedRoute>} />
            <Route path="/customer/free-download/:orderId" element={<ProtectedRoute needRole="customer"><FreeDownloadPage /></ProtectedRoute>} />
            <Route path="/customer/orders" element={<ProtectedRoute needRole="customer"><MyOrdersPage /></ProtectedRoute>} />
            <Route path="/customer/downloads" element={<ProtectedRoute needRole="customer"><DownloadHistoryPage /></ProtectedRoute>} />
            <Route path="/admin/orders" element={<ProtectedRoute needRole="admin"><AdminOrdersPage /></ProtectedRoute>} />
            <Route path="/admin/downloads" element={<ProtectedRoute needRole="admin"><AdminDownloadsPage /></ProtectedRoute>} />
            <Route path="/admin/content" element={<ProtectedRoute needRole="admin"><AdminContentPage /></ProtectedRoute>} />
            <Route path="/admin/notifications" element={<ProtectedRoute needRole="admin"><AdminNotificationsPage /></ProtectedRoute>} />
            <Route path="/admin/users" element={<ProtectedRoute needRole="admin"><AdminUsersPage /></ProtectedRoute>} />
            <Route path="/admin/users/:userId" element={<ProtectedRoute needRole="admin"><AdminUserProfilePage /></ProtectedRoute>} />
            <Route path="/admin/plans" element={<ProtectedRoute needRole="admin"><AdminPlansPage /></ProtectedRoute>} />
            <Route path="/admin/contributor-levels" element={<ProtectedRoute needRole="admin"><AdminContributorLevelsPage /></ProtectedRoute>} />
            <Route path="/admin/categories" element={<ProtectedRoute needRole="admin"><AdminCategoriesPage /></ProtectedRoute>} />
            <Route path="/admin/dashboard-posts" element={<ProtectedRoute needRole="admin"><AdminDashboardPostsPage /></ProtectedRoute>} />

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </Suspense>
      </Router>
    </AuthProvider>
  );
}

export default App;
