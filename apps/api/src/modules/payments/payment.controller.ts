// Payment Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { paymentService } from './payment.service';
import { NotFoundError } from '@ecommerce/shared-types';

export const paymentController = {
  // Create payment for order
  createPayment: asyncHandler(async (req: Request, res: Response) => {
    const { orderId, provider } = req.body;

    const payment = await paymentService.createPayment(req.user!.id, {
      orderId,
      provider,
    });

    res.status(201).json({
      success: true,
      data: {
        payment,
      },
    });
  }),

  // List user payments
  listPayments: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, status } = req.query;
    const result = await paymentService.listPayments(req.user!.id, {
      page: Number(page),
      limit: Number(limit),
      status: status as string,
    });
    res.json({ success: true, data: result });
  }),

  // Get payment by ID
  getPayment: asyncHandler(async (req: Request, res: Response) => {
    const payment = await paymentService.getPayment(req.user!.id, req.params.id, req.user!.role);
    if (!payment) {
      throw new NotFoundError('Payment', req.params.id);
    }
    res.json({ success: true, data: { payment } });
  }),

  // Verify payment (webhook callback)
  verifyPayment: asyncHandler(async (req: Request, res: Response) => {
    const { provider, paymentId, orderId, signature, payload } = req.body;

    const result = await paymentService.verifyPayment({
      userId: req.user!.id,
      provider,
      paymentId,
      orderId,
      signature,
      payload,
      internalPaymentId: req.body.internalPaymentId,
    });

    res.json({ success: true, data: result });
  }),

  // Mock payment success (for testing)
  mockPaymentSuccess: asyncHandler(async (req: Request, res: Response) => {
    const { orderId, paymentId } = req.body;

    const result = await paymentService.mockPaymentSuccess(req.user!.id, orderId, paymentId);
    res.json({ success: true, data: result });
  }),

  // Mock payment failure (for testing)
  mockPaymentFailure: asyncHandler(async (req: Request, res: Response) => {
    const { orderId, paymentId } = req.body;

    const result = await paymentService.mockPaymentFailure(req.user!.id, orderId, paymentId);
    res.json({ success: true, data: result });
  }),

  // Admin: List all payments
  listAllPayments: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, status, provider } = req.query;
    const result = await paymentService.listAllPayments({
      page: Number(page),
      limit: Number(limit),
      status: status as string,
      provider: provider as string,
    });
    res.json({ success: true, data: result });
  }),
};
