// Cart Service

import { Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { NotFoundError, ValidationError, ConflictError } from '@ecommerce/shared-types';
import { CouponType } from '@ecommerce/shared-types';

type CouponWithRelations = Prisma.CouponGetPayload<{
  include: { applicableCategories: true; applicableProducts: true; excludedCategories: true; excludedProducts: true };
}>;
const CART_INCLUDE = {
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          description: true,
          price: true,
          compareAtPrice: true,
          categoryId: true,
          status: true,
          images: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithItems = Prisma.CartGetPayload<{ include: typeof CART_INCLUDE }>;
type CartView = CartWithItems & { subtotal: number; itemCount: number };

export const cartService = {
  // Get or create cart
  async getOrCreateCart(userId?: string, sessionId?: string): Promise<CartView> {
    if (!userId && !sessionId) {
      throw new ValidationError('User or cart session is required');
    }
    let cart: CartWithItems;
    if (userId) {
      cart = await prisma.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
        include: CART_INCLUDE,
      });
    } else {
      cart = await prisma.cart.upsert({
        where: { sessionId },
        create: { sessionId },
        update: {},
        include: CART_INCLUDE,
      });
    }

    // Recalculate totals
    return this.recalculateCart(cart);
  },

  // Add item to cart
  async addToCart(userId: string | undefined, sessionId: string | undefined, productId: string, quantity: number): Promise<CartView> {
    // Validate product
    const product = await prisma.product.findUnique({
      where: { id: productId, deletedAt: null },
      include: { inventory: true, images: { where: { isPrimary: true }, take: 1 } },
    });

    if (!product) {
      throw new NotFoundError('Product', productId);
    }

    if (product.status !== 'ACTIVE') {
      throw new ValidationError('Product is not available for purchase');
    }

    // Check inventory
    const availableQty = (product.inventory?.quantity || 0) - (product.inventory?.reservedQuantity || 0);
    if (product.inventory?.trackQuantity && !product.inventory.allowBackorder && availableQty < quantity) {
      throw new ConflictError(`Only ${availableQty} items available in stock`);
    }

    // Get or create cart
    let cart = await this.getOrCreateCart(userId, sessionId);

    // Check if item already in cart
    const existingItem = cart.items.find(item => item.productId === productId);

    if (existingItem) {
      const newQuantity = existingItem.quantity + quantity;

      // Check inventory for updated quantity
      if (product.inventory?.trackQuantity && !product.inventory.allowBackorder && availableQty < newQuantity) {
        throw new ConflictError(`Only ${availableQty} items available in stock`);
      }

      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: newQuantity,
          unitPrice: product.price,
        },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
          unitPrice: product.price,
        },
      });
    }

    // Get updated cart
    cart = await this.getOrCreateCart(userId, sessionId);
    return cart;
  },

  // Update cart item quantity
  async updateCartItem(userId: string | undefined, sessionId: string | undefined, productId: string, quantity: number): Promise<CartView> {
    if (quantity < 0) {
      throw new ValidationError('Quantity cannot be negative');
    }

    const cart = await this.getOrCreateCart(userId, sessionId);
    const item = cart.items.find(i => i.productId === productId);

    if (!item) {
      throw new NotFoundError('Cart item', productId);
    }

    // Check product availability
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { inventory: true },
    });

    if (!product || product.status !== 'ACTIVE') {
      throw new ValidationError('Product is no longer available');
    }

    const availableQty = (product.inventory?.quantity || 0) - (product.inventory?.reservedQuantity || 0);
    if (product.inventory?.trackQuantity && !product.inventory.allowBackorder && availableQty < quantity) {
      throw new ConflictError(`Only ${availableQty} items available in stock`);
    }

    if (quantity === 0) {
      // Remove item
      await prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      // Update quantity
      await prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity, unitPrice: product.price },
      });
    }

    return this.getOrCreateCart(userId, sessionId);
  },

  // Remove item from cart
  async removeFromCart(userId: string | undefined, sessionId: string | undefined, productId: string): Promise<CartView> {
    const cart = await this.getOrCreateCart(userId, sessionId);
    const item = cart.items.find(i => i.productId === productId);

    if (!item) {
      throw new NotFoundError('Cart item', productId);
    }

    await prisma.cartItem.delete({ where: { id: item.id } });
    return this.getOrCreateCart(userId, sessionId);
  },

  // Clear cart
  async clearCart(userId: string | undefined, sessionId: string | undefined): Promise<void> {
    const cart = await this.getOrCreateCart(userId, sessionId);
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  },

  // Apply coupon to cart
  async applyCoupon(userId: string | undefined, sessionId: string | undefined, code: string): Promise<{
    cart: CartView;
    discountAmount: number;
    coupon: CouponWithRelations;
  }> {
    const cart = await this.getOrCreateCart(userId, sessionId);

    if (cart.items.length === 0) {
      throw new ValidationError('Cannot apply coupon to empty cart');
    }

    // Find coupon
    const coupon = await prisma.coupon.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        applicableCategories: true,
        applicableProducts: true,
        excludedCategories: true,
        excludedProducts: true,
      },
    });

    if (!coupon) {
      throw new NotFoundError('Coupon', code);
    }

    // Validate coupon
    const validation = await this.validateCoupon(coupon, cart, userId);
    if (!validation.valid) {
      throw new ValidationError(validation.error || 'Coupon is not valid');
    }

    // Calculate discount
    const discountAmount = this.calculateCouponDiscount(coupon, cart);

    // Update cart with coupon (store in a way that can be retrieved)
    // For now, we'll return the discount amount for checkout to use
    // In a real implementation, you might store applied coupon on cart

    return {
      cart: await this.getOrCreateCart(userId, sessionId),
      discountAmount,
      coupon,
    };
  },

  // Validate coupon
  async validateCoupon(coupon: CouponWithRelations, cart: CartView, userId?: string): Promise<{ valid: boolean; error?: string }> {
    // Check active
    if (!coupon.isActive) {
      return { valid: false, error: 'Coupon is not active' };
    }

    // Check date range
    const now = new Date();
    if (coupon.startsAt > now) {
      return { valid: false, error: 'Coupon has not started yet' };
    }
    if (coupon.expiresAt < now) {
      return { valid: false, error: 'Coupon has expired' };
    }

    // Check usage limit
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      return { valid: false, error: 'Coupon usage limit reached' };
    }

    // Check user usage limit
    if (userId && coupon.userUsageLimit) {
      const userUsage = await prisma.couponUsage.count({
        where: { couponId: coupon.id, userId },
      });
      if (userUsage >= coupon.userUsageLimit) {
        return { valid: false, error: 'You have reached the usage limit for this coupon' };
      }
    }

    // Check minimum order amount
    if (coupon.minOrderAmount && Number(cart.subtotal) < Number(coupon.minOrderAmount)) {
      return { valid: false, error: `Minimum order amount is ${coupon.minOrderAmount}` };
    }

    // Check applicable categories
    if (coupon.applicableCategories.length > 0) {
      const applicableCategoryIds = coupon.applicableCategories.map(c => c.categoryId);
      const hasApplicable = cart.items.some(item =>
        item.product.categoryId && applicableCategoryIds.includes(item.product.categoryId)
      );
      if (!hasApplicable) {
        return { valid: false, error: 'Coupon not applicable to items in cart' };
      }
    }

    // Check applicable products
    if (coupon.applicableProducts.length > 0) {
      const applicableProductIds = coupon.applicableProducts.map(p => p.productId);
      const hasApplicable = cart.items.some(item => applicableProductIds.includes(item.productId));
      if (!hasApplicable) {
        return { valid: false, error: 'Coupon not applicable to items in cart' };
      }
    }

    // Check excluded categories
    if (coupon.excludedCategories.length > 0) {
      const excludedCategoryIds = coupon.excludedCategories.map(c => c.categoryId);
      const hasExcluded = cart.items.some(item =>
        item.product.categoryId && excludedCategoryIds.includes(item.product.categoryId)
      );
      if (hasExcluded) {
        return { valid: false, error: 'Coupon not applicable to some items in cart' };
      }
    }

    // Check excluded products
    if (coupon.excludedProducts.length > 0) {
      const excludedProductIds = coupon.excludedProducts.map(p => p.productId);
      const hasExcluded = cart.items.some(item => excludedProductIds.includes(item.productId));
      if (hasExcluded) {
        return { valid: false, error: 'Coupon not applicable to some items in cart' };
      }
    }

    return { valid: true };
  },

  // Calculate coupon discount
  calculateCouponDiscount(coupon: CouponWithRelations, cart: CartView): number {
    let discount = 0;
    const subtotal = Number(cart.subtotal);

    switch (coupon.type) {
      case CouponType.PERCENTAGE:
        discount = (subtotal * Number(coupon.value)) / 100;
        break;
      case CouponType.FIXED_AMOUNT:
        discount = Number(coupon.value);
        break;
      case CouponType.FREE_SHIPPING:
        discount = subtotal >= 100 ? 0 : 9.99; // Match the checkout shipping threshold
        break;
    }

    // Apply max discount limit
    if (coupon.maxDiscountAmount && discount > Number(coupon.maxDiscountAmount)) {
      discount = Number(coupon.maxDiscountAmount);
    }

    // Don't exceed subtotal
    return Math.min(discount, subtotal);
  },

  // Remove coupon from cart
  async removeCoupon(userId: string | undefined, sessionId: string | undefined): Promise<CartView> {
    // In a real implementation, you'd remove the applied coupon from cart
    return this.getOrCreateCart(userId, sessionId);
  },

  // Get cart summary for checkout
  async getCartSummary(userId: string | undefined, sessionId: string | undefined): Promise<{
    subtotal: number;
    itemCount: number;
    estimatedTax: number;
    estimatedShipping: number;
    estimatedTotal: number;
    currency: string;
  }> {
    const cart = await this.getOrCreateCart(userId, sessionId);

    const subtotal = Number(cart.subtotal);
    const taxRate = 0.08; // 8% tax
    const estimatedTax = Math.round(subtotal * taxRate * 100) / 100;
    const estimatedShipping = subtotal >= 100 ? 0 : 9.99;
    const estimatedTotal = subtotal + estimatedTax + estimatedShipping;

    return {
      subtotal,
      itemCount: cart.itemCount,
      estimatedTax,
      estimatedShipping,
      estimatedTotal,
      currency: 'USD',
    };
  },

  // Merge guest cart with user cart
  async mergeCarts(userId: string, sessionId: string | undefined): Promise<CartView> {
    if (!sessionId) {
      return this.getOrCreateCart(userId);
    }

    const userCart = await prisma.cart.findUnique({
      where: { userId },
      include: { items: true },
    });

    const guestCart = await prisma.cart.findUnique({
      where: { sessionId },
      include: { items: true },
    });

    if (!guestCart || guestCart.items.length === 0) {
      return this.getOrCreateCart(userId);
    }

    if (!userCart) {
      // Transfer guest cart to user
      await prisma.cart.update({
        where: { id: guestCart.id },
        data: { userId, sessionId: null },
      });
      return this.getOrCreateCart(userId);
    }

    // Merge items
    for (const guestItem of guestCart.items) {
      const existingItem = userCart.items.find(i => i.productId === guestItem.productId);

      if (existingItem) {
        // Update quantity (take max)
        const newQuantity = Math.max(existingItem.quantity, guestItem.quantity);
        await prisma.cartItem.update({
          where: { id: existingItem.id },
          data: { quantity: newQuantity },
        });
      } else {
        // Add new item
        await prisma.cartItem.create({
          data: {
            cartId: userCart.id,
            productId: guestItem.productId,
            quantity: guestItem.quantity,
            unitPrice: guestItem.unitPrice,
          },
        });
      }
    }

    // Delete guest cart
    await prisma.cart.delete({ where: { id: guestCart.id } });

    return this.getOrCreateCart(userId);
  },

  // Recalculate cart totals
  async recalculateCart(cart: CartWithItems): Promise<CartView> {
    let subtotal = 0;
    let itemCount = 0;

    for (const item of cart.items) {
      const itemTotal = Number(item.unitPrice) * item.quantity;
      subtotal += itemTotal;
      itemCount += item.quantity;
    }

    // Update cart with calculated totals
    const updatedCart = await prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: CART_INCLUDE,
    });

    return { ...updatedCart, subtotal, itemCount };
  },

  // Validate cart for checkout
  async validateCartForCheckout(userId: string | undefined, sessionId: string | undefined): Promise<{
    valid: boolean;
    errors: string[];
    cart: CartView;
  }> {
    const cart = await this.getOrCreateCart(userId, sessionId);
    const errors: string[] = [];

    if (cart.items.length === 0) {
      errors.push('Cart is empty');
    }

    for (const item of cart.items) {
      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        include: { inventory: true },
      });

      if (!product) {
        errors.push(`Product ${item.productId} no longer exists`);
        continue;
      }

      if (product.status !== 'ACTIVE') {
        errors.push(`Product "${product.name}" is no longer available`);
        continue;
      }

      if (product.inventory?.trackQuantity && !product.inventory.allowBackorder) {
        const availableQty = (product.inventory.quantity || 0) - (product.inventory.reservedQuantity || 0);
        if (availableQty < item.quantity) {
          errors.push(`Only ${availableQty} of "${product.name}" available (you have ${item.quantity} in cart)`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      cart,
    };
  },
};
