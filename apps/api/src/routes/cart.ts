// Cart Routes

import { Router } from 'express';
import { randomUUID } from 'crypto';
import { config } from '@ecommerce/config';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { addToCartSchema, updateCartItemSchema, applyCouponSchema } from '@ecommerce/validation';
import { validateBody, validateParams } from '../middleware/validate';
import { cartController } from '../modules/cart/cart.controller';
import { uuidSchema } from '@ecommerce/validation';
import { ValidationError } from '@ecommerce/shared-types';

export const cartRoutes = Router();

// Attach the signed-in user when a valid auth cookie/token is present, while still
// allowing anonymous carts to use the browser's x-session-id.
cartRoutes.use(optionalAuthMiddleware);

// All cart routes require authentication (or session for guests)
cartRoutes.use(asyncHandler(async (req, _res, next) => {
  // Allow both authenticated users and guest sessions
  if (req.user) {
    return next();
  }
  // Check for session ID in header or cookie
  let sessionId = req.headers['x-session-id'] as string || req.cookies?.session_id;
  if (sessionId && (sessionId.length > 100 || !/^[A-Za-z0-9_-]+$/.test(sessionId))) {
    throw new ValidationError('Invalid cart session identifier');
  }
  if (!sessionId && req.method === 'GET') {
    sessionId = randomUUID();
    _res.cookie('session_id', sessionId, {
      ...config.cookies,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }
  if (sessionId) {
    (req as any).guestSessionId = sessionId;
    return next();
  }
  throw new ValidationError('A cart session is required for guest cart changes');
}));

// ============================================
// Cart Routes
// ============================================

// Get current cart
cartRoutes.get('/', asyncHandler(cartController.getCart));

// Add item to cart
cartRoutes.post('/items',
  validateBody(addToCartSchema),
  asyncHandler(cartController.addToCart)
);

// Update cart item quantity
cartRoutes.patch('/items/:productId',
  validateParams(uuidSchema),
  validateBody(updateCartItemSchema),
  asyncHandler(cartController.updateCartItem)
);

// Remove item from cart
cartRoutes.delete('/items/:productId',
  validateParams(uuidSchema),
  asyncHandler(cartController.removeFromCart)
);

// Clear cart
cartRoutes.delete('/', asyncHandler(cartController.clearCart));

// Apply coupon to cart
cartRoutes.post('/coupon',
  validateBody(applyCouponSchema),
  asyncHandler(cartController.applyCoupon)
);

// Remove coupon from cart
cartRoutes.delete('/coupon',
  asyncHandler(cartController.removeCoupon)
);

// Get cart summary (for checkout preview)
cartRoutes.get('/summary', asyncHandler(cartController.getCartSummary));

// Merge guest cart with user cart (after login)
cartRoutes.post('/merge',
  authMiddleware,
  asyncHandler(cartController.mergeCart)
);
