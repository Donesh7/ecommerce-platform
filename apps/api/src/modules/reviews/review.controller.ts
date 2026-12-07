import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { reviewService } from './review.service';

export const reviewController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await reviewService.listProductReviews(
      req.query.productId as string,
      Number(req.query.page || 1),
      Number(req.query.limit || 20),
    );
    res.json({ success: true, data: result });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const review = await reviewService.createReview(req.user!.id, req.body);
    res.status(201).json({ success: true, data: { review } });
  }),
};
