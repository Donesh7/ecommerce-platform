// Order Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, idempotencyMiddleware, requirePermission } from '../middleware/auth';
import { createOrderSchema, updateOrderStatusSchema, cancelOrderSchema, orderFiltersSchema } from '@ecommerce/validation';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { orderController } from '../modules/orders/order.controller';
import { uuidSchema } from '@ecommerce/validation';
import { z } from 'zod';
import { auditAdminAction } from '../middleware/audit';

export const orderRoutes = Router();

// All order routes require authentication
orderRoutes.use(authMiddleware);

// ============================================
// Customer Routes
// ============================================

// List user orders
orderRoutes.get('/', validateQuery(orderFiltersSchema), asyncHandler(orderController.listOrders));

// Get order by ID
orderRoutes.get('/:id', validateParams(uuidSchema), asyncHandler(orderController.getOrder));

// Create order from cart
orderRoutes.post('/', idempotencyMiddleware, validateBody(createOrderSchema), asyncHandler(orderController.createOrder));

// Cancel order
orderRoutes.post('/:id/cancel', validateParams(uuidSchema), validateBody(cancelOrderSchema), asyncHandler(orderController.cancelOrder));

// Request refund
orderRoutes.post('/:id/refund', validateParams(uuidSchema), asyncHandler(orderController.requestRefund));

// ============================================
// Admin Routes
// ============================================

// List all orders (admin)
orderRoutes.get('/admin/all', requirePermission('order:read'), validateQuery(orderFiltersSchema), asyncHandler(orderController.listAllOrders));

const refundListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const reviewRefundSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().min(3).max(500).optional(),
}).superRefine((value, ctx) => {
  if (value.action === 'REJECT' && !value.reason) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reason'], message: 'A reason is required to reject a refund.' });
  }
});

orderRoutes.get('/admin/refunds', requirePermission('order:refund'), validateQuery(refundListSchema), asyncHandler(orderController.listRefundRequests));
orderRoutes.patch('/admin/refunds/:refundId', requirePermission('order:refund'), validateParams(uuidSchema), validateBody(reviewRefundSchema), asyncHandler(orderController.reviewRefundRequest));

// Update order status (admin)
orderRoutes.patch('/admin/:id/status', requirePermission('order:update'), validateParams(uuidSchema), auditAdminAction('ORDER_STATUS_UPDATED', 'Order'), validateBody(updateOrderStatusSchema), asyncHandler(orderController.updateOrderStatus));
