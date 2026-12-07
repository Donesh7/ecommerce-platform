import { Router } from 'express';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody, validateQuery } from '../middleware/validate';
import { createReviewSchema, paginationSchema, uuidSchema } from '@ecommerce/validation';
import { reviewController } from '../modules/reviews/review.controller';

export const reviewRoutes = Router();

reviewRoutes.get('/',
  optionalAuthMiddleware,
  validateQuery(paginationSchema.extend({ productId: uuidSchema })),
  asyncHandler(reviewController.list),
);

reviewRoutes.post('/',
  authMiddleware,
  validateBody(createReviewSchema),
  asyncHandler(reviewController.create),
);
