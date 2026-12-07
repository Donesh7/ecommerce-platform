import { Router } from 'express';
import { z } from 'zod';
import { requirePermission, authMiddleware } from '../middleware/auth';
import { validateQuery } from '../middleware/validate';
import { asyncHandler } from '../middleware/errorHandler';
import { auditService } from '../modules/audit/audit.service';

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().trim().min(1).max(100).optional(),
  entity: z.string().trim().min(1).max(50).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  path: ['to'], message: 'The end date must be after the start date.',
});

export const auditLogRoutes = Router();
auditLogRoutes.use(authMiddleware, requirePermission('audit:read'));
auditLogRoutes.get('/', validateQuery(querySchema), asyncHandler(async (req, res) => {
  const result = await auditService.list(req.query as unknown as z.infer<typeof querySchema>);
  res.json({ success: true, data: result });
}));
