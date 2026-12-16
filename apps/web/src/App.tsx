// Main App Component with Routing

import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ChatWidget } from './components/ChatWidget';
// import { CartDrawer } from './components/CartDrawer';
// import { ToastContainer } from './components/Toast';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminRoute } from './components/AdminRoute';
import { LoadingSpinner } from './components/ui/LoadingSpinner';

// Page Components (Lazy loaded for code splitting)
const Home = lazy(() => import('./pages/Home').then(m => ({ default: m.Home })));
const Products = lazy(() => import('./pages/Products').then(m => ({ default: m.Products })));
const ProductDetail = lazy(() => import('./pages/ProductDetail').then(m => ({ default: m.ProductDetail })));
const Cart = lazy(() => import('./pages/Cart').then(m => ({ default: m.Cart })));
const Checkout = lazy(() => import('./pages/Checkout').then(m => ({ default: m.Checkout })));
const Login = lazy(() => import('./pages/auth/Login').then(m => ({ default: m.Login })));
const Register = lazy(() => import('./pages/auth/Register').then(m => ({ default: m.Register })));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword').then(m => ({ default: m.ResetPassword })));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail').then(m => ({ default: m.VerifyEmail })));
const Account = lazy(() => import('./pages/Account').then(m => ({ default: m.Account })));
const Wishlist = lazy(() => import('./pages/Wishlist').then(m => ({ default: m.Wishlist })));
const Orders = lazy(() => import('./pages/Orders').then(m => ({ default: m.Orders })));
const OrderDetail = lazy(() => import('./pages/OrderDetail').then(m => ({ default: m.OrderDetail })));
// const ResetPassword = lazy(() => import('./pages/auth/ResetPassword').then(m => ({ default: m.ResetPassword })));
// const Account = lazy(() => import('./pages/account/Account').then(m => ({ default: m.Account })));
// const Orders = lazy(() => import('./pages/account/Orders').then(m => ({ default: m.Orders })));
// const OrderDetail = lazy(() => import('./pages/account/OrderDetail').then(m => ({ default: m.OrderDetail })));
// const Addresses = lazy(() => import('./pages/account/Addresses').then(m => ({ default: m.Addresses })));
// const Wishlist = lazy(() => import('./pages/account/Wishlist').then(m => ({ default: m.Wishlist })));
// const Profile = lazy(() => import('./pages/account/Profile').then(m => ({ default: m.Profile })));
const NotFound = lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFound })));

// Admin pages
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard').then(m => ({ default: m.AdminDashboard })));
const AdminProducts = lazy(() => import('./pages/admin/Products').then(m => ({ default: m.AdminProducts })));
const AdminCategories = lazy(() => import('./pages/admin/Categories').then(m => ({ default: m.AdminCategories })));
const AdminOrders = lazy(() => import('./pages/admin/Orders').then(m => ({ default: m.AdminOrders })));
const AdminCustomers = lazy(() => import('./pages/admin/Customers').then(m => ({ default: m.AdminCustomers })));
const AdminCoupons = lazy(() => import('./pages/admin/Coupons').then(m => ({ default: m.AdminCoupons })));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics').then(m => ({ default: m.AdminAnalytics })));
const AdminAuditLogs = lazy(() => import('./pages/admin/AuditLogs').then(m => ({ default: m.AdminAuditLogs })));

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingSpinner size="lg" />
    </div>
  );
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  const selectedCategory = new URLSearchParams(search).get('category');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, selectedCategory]);

  return null;
}

function App() {
  const { loading: authLoading } = useAuth();

  if (authLoading) {
    return <LoadingFallback />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <ScrollToTop />
      <Suspense fallback={<LoadingFallback />}>
        <Header />
        <main className="flex-1">
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/:id" element={<ProductDetail />} />
            <Route path="/products/slug/:slug" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />

            {/* Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />

            {/* Protected Customer Routes */}
            <Route element={<ProtectedRoute><Checkout /></ProtectedRoute>} path="/checkout" />
            <Route path="/account/*" element={<ProtectedRoute><Account /></ProtectedRoute>} />
            <Route path="/account/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
            <Route path="/account/orders/:id" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Account /></ProtectedRoute>} />
            <Route path="/my-profile" element={<ProtectedRoute><Account /></ProtectedRoute>} />
            <Route path="/wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />

            {/* Admin Routes */}
            <Route element={<AdminRoute><AdminDashboard /></AdminRoute>} path="/admin" />
            <Route element={<AdminRoute><AdminProducts /></AdminRoute>} path="/admin/products/*" />
            <Route element={<AdminRoute><AdminCategories /></AdminRoute>} path="/admin/categories/*" />
            <Route element={<AdminRoute><AdminOrders /></AdminRoute>} path="/admin/orders/*" />
            <Route element={<AdminRoute><AdminCustomers /></AdminRoute>} path="/admin/customers/*" />
            <Route element={<AdminRoute><AdminCoupons /></AdminRoute>} path="/admin/coupons/*" />
            <Route element={<AdminRoute><AdminAnalytics /></AdminRoute>} path="/admin/analytics/*" />
            <Route element={<AdminRoute><AdminAuditLogs /></AdminRoute>} path="/admin/audit-logs" />

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
        <ChatWidget />
      </Suspense>
      {/* <CartDrawer />
      <ToastContainer /> */}
    </div>
  );
}

export default App;
