// API Service - Centralized HTTP client with interceptors

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { clearAuthTokens, refreshAccessToken } from '../utils/auth';
import { API_BASE_URL } from '../config/api';
import { getCsrfToken } from '../utils/csrf';
import { createGuestSessionId } from '../utils/guestSession';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth headers
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes((config.method || 'get').toUpperCase())) {
      config.headers.set('X-CSRF-Token', await getCsrfToken());
    }
    if (typeof window !== 'undefined') {
      let sessionId = window.localStorage.getItem('guest_session_id');
      if (!sessionId) {
        sessionId = createGuestSessionId(window.crypto);
        window.localStorage.setItem('guest_session_id', sessionId);
      }
      config.headers.set('x-session-id', sessionId);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle token refresh
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Handle 401 Unauthorized
    const publicAuthRequest = /\/auth\/(login|register|google|forgot-password|reset-password|verify-email|resend-verification|refresh|csrf-token)(?:\?|$)/.test(originalRequest.url || '');
    if (error.response?.status === 401 && !publicAuthRequest && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        // Try to refresh token
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          return api(originalRequest);
        }
        clearAuthTokens();
        if (typeof window !== 'undefined') {
          window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
        }
      } catch (refreshError) {
        // Refresh failed - clear tokens and redirect to login
        clearAuthTokens();
        if (typeof window !== 'undefined') {
          window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// API methods
export const apiClient = {
  // Auth
  auth: {
    register: (data: { email: string; password: string; firstName: string; lastName: string; phone?: string }) =>
      api.post('/auth/register', data),
    login: (data: { email: string; password: string; rememberMe?: boolean }) =>
      api.post('/auth/login', data),
    googleLogin: (credential: string) => api.post('/auth/google', { credential }),
    logout: () => api.post('/auth/logout'),
    logoutAll: () => api.post('/auth/logout-all'),
    refresh: () => api.post('/auth/refresh'),
    me: () => api.get('/auth/me'),
    changePassword: (data: { currentPassword: string; newPassword: string }) =>
      api.post('/auth/change-password', data),
    forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
    resetPassword: (data: { token: string; password: string }) =>
      api.post('/auth/reset-password', data),
    verifyEmail: (token: string) => api.post('/auth/verify-email', { token }),
    resendVerification: (email: string) => api.post('/auth/resend-verification', { email }),
  },

  chat: {
    send: (messages: Array<{ role: 'user' | 'assistant'; content: string }>) =>
      api.post('/chat', { messages }),
  },

  // Users
  users: {
    adminList: (params?: { page?: number; limit?: number; search?: string }) => api.get('/users', { params }),
    updateAdminRole: (id: string, role: string) => api.patch(`/users/${id}/role`, { role }),
    updateAdminStatus: (id: string, status: string) => api.patch(`/users/${id}/status`, { status }),
    listRolesAndPermissions: () => api.get('/users/roles'),
    updateRolePermissions: (roleName: string, permissions: string[]) => api.patch(`/users/roles/${encodeURIComponent(roleName)}/permissions`, { permissions }),
    getProfile: () => api.get('/users/me'),
    updateProfile: (data: { firstName?: string; lastName?: string; phone?: string | null; avatar?: string | null }) =>
      api.patch('/users/me', data),
    deleteAccount: () => api.delete('/users/me'),
  },

  // Addresses
  addresses: {
    list: () => api.get('/addresses'),
    get: (id: string) => api.get(`/addresses/${id}`),
    create: (data: {
      type: 'SHIPPING' | 'BILLING';
      firstName: string;
      lastName: string;
      company?: string;
      street: string;
      street2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      phone?: string;
      isDefault?: boolean;
    }) => api.post('/addresses', data),
    update: (id: string, data: Partial<{
      type: 'SHIPPING' | 'BILLING';
      firstName: string;
      lastName: string;
      company?: string;
      street: string;
      street2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      phone?: string;
      isDefault?: boolean;
    }>) => api.patch(`/addresses/${id}`, data),
    delete: (id: string) => api.delete(`/addresses/${id}`),
    setDefault: (id: string) => api.post(`/addresses/${id}/default`),
  },

  // Products
  products: {
    list: (params?: {
      page?: number;
      limit?: number;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
      categoryId?: string;
      status?: string;
      isFeatured?: boolean;
      minPrice?: number;
      maxPrice?: number;
      search?: string;
      tags?: string[];
      inStock?: boolean;
    }) => api.get('/products', { params }),
    adminList: (params?: Record<string, string | number>) => api.get('/products/admin/list', { params }),
    adminGet: (id: string) => api.get(`/products/admin/${id}`),
    get: (id: string) => api.get(`/products/${id}`),
    getBySlug: (slug: string) => api.get(`/products/slug/${slug}`),
    getFeatured: (limit?: number) => api.get('/products/featured/list', { params: { limit } }),
    getRelated: (id: string, limit?: number) => api.get(`/products/${id}/related`, { params: { limit } }),
    search: (params?: {
      page?: number;
      limit?: number;
      q?: string;
      categoryId?: string;
      minPrice?: number;
      maxPrice?: number;
      inStock?: boolean;
      tags?: string[];
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    }) => api.get('/products/search/q', { params }),
    create: (data: {
      sku: string;
      name: string;
      slug: string;
      description?: string;
      shortDescription?: string;
      price: number;
      compareAtPrice?: number;
      cost?: number;
      weight?: number;
      categoryId: string;
      status?: string;
      isFeatured?: boolean;
      tags?: string[];
      metaTitle?: string;
      metaDescription?: string;
      inventory?: { quantity: number; lowStockThreshold?: number; trackQuantity?: boolean; allowBackorder?: boolean };
      images?: Array<{ url: string; altText?: string; sortOrder?: number; isPrimary?: boolean }>;
    }) => api.post('/products', data),
    update: (id: string, data: Record<string, unknown>) => api.patch(`/products/${id}`, data),
    updateInventory: (id: string, data: { quantity: number; lowStockThreshold: number; trackQuantity: boolean; allowBackorder: boolean }) =>
      api.patch(`/products/${id}/inventory`, data),
    delete: (id: string) => api.delete(`/products/${id}`),
  },

  // Categories
  categories: {
    list: (params?: { page?: number; limit?: number; parentId?: string; isActive?: boolean; search?: string }) =>
      api.get('/categories', { params }),
    create: (data: { name: string; slug: string; description?: string; parentId?: string; image?: string | null; isActive?: boolean; sortOrder?: number }) =>
      api.post('/categories', data),
    update: (id: string, data: Partial<{ name: string; slug: string; description?: string; parentId: string | null; image?: string | null; isActive: boolean; sortOrder: number }>) =>
      api.patch(`/categories/${id}`, data),
    delete: (id: string) => api.delete(`/categories/${id}`),
    getTree: () => api.get('/categories/tree'),
    get: (id: string) => api.get(`/categories/${id}`),
    getBySlug: (slug: string) => api.get(`/categories/slug/${slug}`),
    getProducts: (id: string, params?: { page?: number; limit?: number; sortBy?: string; sortOrder?: 'asc' | 'desc' }) =>
      api.get(`/categories/${id}/products`, { params }),
  },

  images: {
    upload: (file: File) => {
      const form = new FormData();
      form.append('image', file);
      return api.post<{ data: { image: { id: string; url: string; mimeType: string; size: number } } }>(
        '/images/upload',
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
    },
  },

  // Cart
  cart: {
    get: () => api.get('/cart'),
    addItem: (productId: string, quantity: number) => api.post('/cart/items', { productId, quantity }),
    updateItem: (productId: string, quantity: number) => api.patch(`/cart/items/${productId}`, { quantity }),
    removeItem: (productId: string) => api.delete(`/cart/items/${productId}`),
    clear: () => api.delete('/cart'),
    applyCoupon: (code: string) => api.post('/cart/coupon', { code }),
    removeCoupon: () => api.delete('/cart/coupon'),
    getSummary: () => api.get('/cart/summary'),
    merge: () => api.post('/cart/merge'),
  },

  // Orders
  orders: {
    list: (params?: { page?: number; limit?: number; status?: string; startDate?: string; endDate?: string }) =>
      api.get('/orders', { params }),
    get: (id: string) => api.get(`/orders/${id}`),
    create: (data: { shippingAddressId: string; billingAddressId?: string; couponCode?: string; productId?: string; quantity?: number; notes?: string }, idempotencyKey: string) =>
      api.post('/orders', data, { headers: { 'X-Idempotency-Key': idempotencyKey } }),
    cancel: (id: string, reason: string) => api.post(`/orders/${id}/cancel`, { reason }),
    requestRefund: (id: string) => api.post(`/orders/${id}/refund`),
    adminList: (params?: { page?: number; limit?: number; status?: string; startDate?: string; endDate?: string }) =>
      api.get('/orders/admin/all', { params }),
    listRefundRequests: (params?: { page?: number; limit?: number }) => api.get('/orders/admin/refunds', { params }),
    reviewRefund: (refundId: string, action: 'APPROVE' | 'REJECT', reason?: string) =>
      api.patch(`/orders/admin/refunds/${refundId}`, { action, reason }),
  },

  // Payments
  payments: {
    list: (params?: { page?: number; limit?: number; status?: string }) =>
      api.get('/payments', { params }),
    get: (id: string) => api.get(`/payments/${id}`),
    create: (data: { orderId: string; provider: 'MOCK' }) =>
      api.post('/payments', data),
    verify: (data: { provider: 'MOCK'; paymentId: string; orderId: string; signature?: string; payload?: Record<string, unknown>; internalPaymentId?: string }) =>
      api.post('/payments/verify', data),
    mockSuccess: (orderId: string, paymentId?: string) => api.post('/payments/mock/success', { orderId, paymentId }),
    mockFailure: (orderId: string, paymentId?: string) => api.post('/payments/mock/failure', { orderId, paymentId }),
  },

  // Coupons
  coupons: {
    validate: (code: string) => api.post('/cart/coupon', { code }),
    listAdmin: (params?: { page?: number; limit?: number; search?: string }) => api.get('/coupons/admin', { params }),
    create: (data: Record<string, unknown>) => api.post('/coupons/admin', data),
    update: (id: string, data: Record<string, unknown>) => api.patch(`/coupons/admin/${id}`, data),
    delete: (id: string) => api.delete(`/coupons/admin/${id}`),
  },

  // Reviews
  reviews: {
    list: (productId: string, params?: { page?: number; limit?: number }) =>
      api.get(`/reviews`, { params: { productId, ...params } }),
    create: (data: { productId: string; orderId?: string; rating: number; title?: string; comment?: string; images?: string[] }) =>
      api.post('/reviews', data),
  },

  // Wishlist
  wishlist: {
    list: () => api.get('/users/me/wishlist'),
    add: (productId: string) => api.post('/users/me/wishlist', { productId }),
    remove: (productId: string) => api.delete(`/users/me/wishlist/${productId}`),
    check: (productId: string) => api.get(`/users/me/wishlist/check/${productId}`),
  },

  // Notifications
  notifications: {
    list: (params?: { page?: number; limit?: number; unreadOnly?: boolean }) =>
      api.get('/users/me/notifications', { params }),
    markAsRead: (id: string) => api.patch(`/users/me/notifications/${id}/read`),
    markAllAsRead: () => api.patch('/users/me/notifications/read-all'),
  },

  auditLogs: {
    list: (params?: { page?: number; limit?: number; action?: string; entity?: string; from?: string; to?: string }) =>
      api.get('/audit-logs', { params }),
  },

  analytics: {
    overview: (days = 30) => api.get('/analytics/overview', { params: { days } }),
  },
};

export default apiClient;
