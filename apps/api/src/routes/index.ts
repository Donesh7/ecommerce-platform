// API Routes Entry Point

import { Router } from 'express';
import { authRoutes } from './auth';
import { userRoutes } from './users';
import { productRoutes } from './products';
import { categoryRoutes } from './categories';
import { cartRoutes } from './cart';
import { addressRoutes } from './addresses';
import { orderRoutes } from './orders';
import { paymentRoutes } from './payments';
import { healthRoutes } from './health';
import { reviewRoutes } from './reviews';
import { auditLogRoutes } from './audit-logs';
import { couponRoutes } from './coupons';
import { analyticsRoutes } from './analytics';
import { imageRoutes } from './images';
import { chatRoutes } from './chat';

export const apiRoutes = Router();

// API Version prefix is handled in the main app.
apiRoutes.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      version: 'v1',
      basePath: '/api/v1',
      routes: {
        health: '/health',
        auth: '/auth',
        users: '/users',
        addresses: '/addresses',
        products: '/products',
        categories: '/categories',
        cart: '/cart',
        orders: '/orders',
        coupons: '/coupons',
        payments: '/payments',
        reviews: '/reviews',
        auditLogs: '/audit-logs',
        analytics: '/analytics',
        images: '/images',
        chat: '/chat',
      },
    },
  });
});

// Health check
apiRoutes.use('/', healthRoutes);

// Authentication
apiRoutes.use('/auth', authRoutes);

// User management (protected)
apiRoutes.use('/users', userRoutes);

// Addresses (protected)
apiRoutes.use('/addresses', addressRoutes);

// Products & Categories (public read, protected write)
apiRoutes.use('/products', productRoutes);
apiRoutes.use('/categories', categoryRoutes);

// Cart (protected)
apiRoutes.use('/cart', cartRoutes);

// Orders (protected)
apiRoutes.use('/orders', orderRoutes);
apiRoutes.use('/coupons', couponRoutes);

// Payments (protected)
apiRoutes.use('/payments', paymentRoutes);

// Product reviews
apiRoutes.use('/reviews', reviewRoutes);

// Admin audit history (permission checked by route middleware)
apiRoutes.use('/audit-logs', auditLogRoutes);
apiRoutes.use('/analytics', analyticsRoutes);
apiRoutes.use('/images', imageRoutes);
apiRoutes.use('/chat', chatRoutes);

// 404 for unknown API routes
apiRoutes.use('*', (req, res) => {
  const requestId = req.requestId || 'unknown';
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'API endpoint not found',
    },
    meta: {
      timestamp: new Date().toISOString(),
      requestId,
    },
  });
});
