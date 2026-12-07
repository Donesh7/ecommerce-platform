// Payment Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, requirePermission } from '../middleware/auth';
import { createPaymentSchema, verifyPaymentSchema, mockPaymentActionSchema, paymentFiltersSchema, adminPaymentFiltersSchema } from '@ecommerce/validation';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { paymentController } from '../modules/payments/payment.controller';
import { uuidSchema } from '@ecommerce/validation';

export const paymentRoutes = Router();

// All payment routes require authentication
paymentRoutes.use(authMiddleware);

// ============================================
// Customer Routes
// ============================================

// Create payment for order
paymentRoutes.post('/', validateBody(createPaymentSchema), asyncHandler(paymentController.createPayment));

// List user payments
paymentRoutes.get('/', validateQuery(paymentFiltersSchema), asyncHandler(paymentController.listPayments));

// Admin: List all payments. Keep this before `/:id` so "admin" is not parsed
// as a payment ID.
paymentRoutes.get('/admin/all', requirePermission('order:read'), validateQuery(adminPaymentFiltersSchema), asyncHandler(paymentController.listAllPayments));

// Get payment by ID
paymentRoutes.get('/:id', validateParams(uuidSchema), asyncHandler(paymentController.getPayment));

// Verify payment (webhook callback)
paymentRoutes.post('/verify', validateBody(verifyPaymentSchema), asyncHandler(paymentController.verifyPayment));

// Mock payment success (for testing)
paymentRoutes.post('/mock/success', validateBody(mockPaymentActionSchema), asyncHandler(paymentController.mockPaymentSuccess));

// Mock payment failure (for testing)
paymentRoutes.post('/mock/failure', validateBody(mockPaymentActionSchema), asyncHandler(paymentController.mockPaymentFailure));

// ============================================
// Admin Routes
// ============================================

