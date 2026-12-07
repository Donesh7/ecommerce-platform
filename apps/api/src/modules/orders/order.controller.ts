// Order Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { orderService } from './order.service';
import { NotFoundError } from '@ecommerce/shared-types';

export const orderController = {
  // List user orders
  listOrders: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, status, startDate, endDate } = req.query;
    const result = await orderService.listOrders(req.user!.id, {
      page: Number(page),
      limit: Number(limit),
      status: status as string,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
    });
    res.json({ success: true, data: result });
  }),

  // Get order by ID
  getOrder: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.getOrderById(req.user!.id, req.params.id, req.user!.role);
    if (!order) {
      throw new NotFoundError('Order', req.params.id);
    }
    res.json({ success: true, data: { order } });
  }),

  // Create order from cart
  createOrder: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.createOrder(req.user!.id, req.body, req.idempotencyKey);
    res.status(201).json({ success: true, data: { order } });
  }),

  // Cancel order
  cancelOrder: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.cancelOrder(req.user!.id, req.params.id, req.body.reason, req.user!.role);
    res.json({ success: true, data: { order } });
  }),

  // Request refund
  requestRefund: asyncHandler(async (req: Request, res: Response) => {
    const refund = await orderService.requestRefund(req.user!.id, req.params.id);
    res.status(201).json({ success: true, data: { refund } });
  }),

  listRefundRequests: asyncHandler(async (req: Request, res: Response) => {
    const result = await orderService.listRefundRequests(Number(req.query.page) || 1, Number(req.query.limit) || 20);
    res.json({ success: true, data: result });
  }),

  reviewRefundRequest: asyncHandler(async (req: Request, res: Response) => {
    const refund = await orderService.reviewRefundRequest(req.params.refundId, req.user!.id, req.body.action, req.body.reason);
    res.json({ success: true, data: { refund } });
  }),

  // Admin: List all orders
  listAllOrders: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, status, userId, startDate, endDate } = req.query;
    const result = await orderService.listAllOrders({
      page: Number(page),
      limit: Number(limit),
      status: status as string,
      userId: userId as string,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
    });
    res.json({ success: true, data: result });
  }),

  // Admin: Update order status
  updateOrderStatus: asyncHandler(async (req: Request, res: Response) => {
    const order = await orderService.updateOrderStatus(req.params.id, req.body.status, req.body.notes);
    res.json({ success: true, data: { order } });
  }),
};
