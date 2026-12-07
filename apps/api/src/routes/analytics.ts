import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware, requirePermission } from '../middleware/auth';
import { validateQuery } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';
import { analyticsService } from '../modules/analytics/analytics.service';

export const analyticsRoutes = Router();
analyticsRoutes.use(authMiddleware, requirePermission('analytics:read'));
analyticsRoutes.get('/overview', validateQuery(z.object({ days: z.coerce.number().int().min(7).max(90).default(30) })), asyncHandler(async (req, res) => {
  const result = await analyticsService.overview(Number(req.query.days));
  res.json({ success: true, data: result });
}));
