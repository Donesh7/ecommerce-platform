import { Router } from 'express';
import { authMiddleware, requireAnyPermission } from '../middleware/auth';
import { auditAdminAction } from '../middleware/audit';
import { asyncHandler } from '../middleware/errorHandler';
import { imageController } from '../modules/images/image.controller';

export const imageRoutes = Router();

imageRoutes.post(
  '/upload',
  authMiddleware,
  requireAnyPermission('product:create', 'product:update', 'category:create', 'category:update'),
  auditAdminAction('IMAGE_UPLOADED', 'Image'),
  asyncHandler(imageController.upload),
);
