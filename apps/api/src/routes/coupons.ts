import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware, requirePermission } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { createCouponSchema, updateCouponSchema, uuidSchema } from '@ecommerce/validation';
import { couponController } from '../modules/coupons/coupon.controller';

export const couponRoutes = Router();
couponRoutes.use(authMiddleware);

couponRoutes.get('/admin', requirePermission('coupon:read'), validateQuery(z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
})), asyncHandler(couponController.list));

couponRoutes.post('/admin', requirePermission('coupon:create'), validateBody(createCouponSchema), asyncHandler(couponController.create));
couponRoutes.patch('/admin/:id', requirePermission('coupon:update'), validateParams(uuidSchema), validateBody(updateCouponSchema), asyncHandler(couponController.update));
couponRoutes.delete('/admin/:id', requirePermission('coupon:delete'), validateParams(uuidSchema), asyncHandler(couponController.remove));
