// Cart Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { cartService } from './cart.service';
import { logger } from '@ecommerce/infrastructure';

export const cartController = {
  // Get current cart
  getCart: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;

    const cart = await cartService.getOrCreateCart(userId, sessionId);
    res.json({ success: true, data: { cart } });
  }),

  // Add item to cart
  addToCart: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;
    const { productId, quantity } = req.body;

    const cart = await cartService.addToCart(userId, sessionId, productId, quantity);
    logger.info('Item added to cart', { userId, productId, quantity });
    res.status(201).json({ success: true, data: { cart } });
  }),

  // Update cart item quantity
  updateCartItem: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;
    const { productId } = req.params;
    const { quantity } = req.body;

    const cart = await cartService.updateCartItem(userId, sessionId, productId, quantity);
    logger.info('Cart item updated', { userId, productId, quantity });
    res.json({ success: true, data: { cart } });
  }),

  // Remove item from cart
  removeFromCart: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;
    const { productId } = req.params;

    const cart = await cartService.removeFromCart(userId, sessionId, productId);
    logger.info('Item removed from cart', { userId, productId });
    res.json({ success: true, data: { cart } });
  }),

  // Clear cart
  clearCart: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;

    await cartService.clearCart(userId, sessionId);
    logger.info('Cart cleared', { userId });
    res.json({ success: true, message: 'Cart cleared' });
  }),

  // Apply coupon to cart
  applyCoupon: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;
    const { code } = req.body;

    const result = await cartService.applyCoupon(userId, sessionId, code);
    logger.info('Coupon applied', { userId });
    res.json({ success: true, data: result });
  }),

  // Remove coupon from cart
  removeCoupon: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;

    const cart = await cartService.removeCoupon(userId, sessionId);
    logger.info('Coupon removed', { userId });
    res.json({ success: true, data: { cart } });
  }),

  // Get cart summary
  getCartSummary: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.id;
    const sessionId = (req as any).guestSessionId;

    const summary = await cartService.getCartSummary(userId, sessionId);
    res.json({ success: true, data: summary });
  }),

  // Merge guest cart with user cart
  mergeCart: asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const sessionId = (req as any).guestSessionId;

    const cart = await cartService.mergeCarts(userId, sessionId);
    logger.info('Carts merged', { userId });
    res.json({ success: true, data: { cart } });
  }),
};
