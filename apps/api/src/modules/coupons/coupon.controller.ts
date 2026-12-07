import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { couponService } from './coupon.service';

export const couponController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 20;
    const result = await couponService.list(page, limit, req.query.search as string | undefined);
    res.json({ success: true, data: result });
  }),
  create: asyncHandler(async (req: Request, res: Response) => {
    const coupon = await couponService.create(req.body, req.user!.id);
    res.status(201).json({ success: true, data: { coupon } });
  }),
  update: asyncHandler(async (req: Request, res: Response) => {
    const coupon = await couponService.update(req.params.id, req.body, req.user!.id);
    res.json({ success: true, data: { coupon } });
  }),
  remove: asyncHandler(async (req: Request, res: Response) => {
    await couponService.remove(req.params.id, req.user!.id);
    res.json({ success: true, message: 'Coupon deleted' });
  }),
};
