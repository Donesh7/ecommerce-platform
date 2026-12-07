// Order Service

import { Order, OrderStatus, PaymentStatus, PaymentProvider, RefundStatus, NotificationType, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { eventEmitter, EVENTS } from '@ecommerce/infrastructure';
import { cartService } from '../cart/cart.service';
import { productService } from '../products/product.service';
import { NotFoundError, ValidationError, ConflictError } from '@ecommerce/shared-types';
import { PaginatedResponse } from '@ecommerce/shared-types';
import { generateOrderNumber } from '@ecommerce/config';
import { createHash } from 'node:crypto';

type OrderWithRelations = Prisma.OrderGetPayload<{
  include: {
    items: { include: { product: { select: { id: true; name: true; slug: true; images: { where: { isPrimary: true }; take: number } } } } };
    payments: { select: { id: true; amount: true; currency: true; status: true; method: true; capturedAt: true; createdAt: true } };
    refunds: { select: { id: true; amount: true; reason: true; status: true; processedAt: true; createdAt: true } };
  };
}>;
const REFUND_WINDOW_DAYS = 30;

function getOrderRequestHash(data: Record<string, unknown>): string {
  const normalized = Object.fromEntries(Object.entries(data).sort(([left], [right]) => left.localeCompare(right)));
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

function getIdempotencyResponse(response: Prisma.JsonValue | null): { orderId?: string; requestHash?: string } {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return {};
  return {
    orderId: typeof response.orderId === 'string' ? response.orderId : undefined,
    requestHash: typeof response.requestHash === 'string' ? response.requestHash : undefined,
  };
}

export const orderService = {
  // List user orders
  async listOrders(userId: string, params: {
    page: number;
    limit: number;
    status?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<PaginatedResponse<Order>> {
    const { page, limit, status, startDate, endDate } = params;

    const where: Prisma.OrderWhereInput = { userId };
    if (status) where.status = status as OrderStatus;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true, slug: true, images: { where: { isPrimary: true }, take: 1 } } },
            },
          },
          payments: { select: { id: true, status: true, amount: true, provider: true, method: true } },
          refunds: { select: { id: true, status: true, amount: true, reason: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  // Get order by ID (with ownership check)
  async getOrderById(userId: string, orderId: string, userRole: string): Promise<OrderWithRelations | null> {
    const where: Prisma.OrderWhereInput = { id: orderId };
    if (userRole === 'CUSTOMER') {
      where.userId = userId;
    }

    return prisma.order.findFirst({
      where,
      include: {
        items: {
          include: {
            product: { select: { id: true, name: true, slug: true, images: { where: { isPrimary: true }, take: 1 } } },
          },
        },
        payments: {
          select: { id: true, amount: true, currency: true, status: true, method: true, capturedAt: true, createdAt: true },
        },
        refunds: {
          select: { id: true, amount: true, reason: true, status: true, processedAt: true, createdAt: true },
        },
      },
    });
  },

  // Create order from cart
  async createOrder(userId: string, data: {
    shippingAddressId: string;
    billingAddressId?: string;
    couponCode?: string;
    productId?: string;
    quantity?: number;
    notes?: string;
  }, requestIdempotencyKey?: string): Promise<Order> {
    const scopedIdempotencyKey = requestIdempotencyKey ? `${userId}:${requestIdempotencyKey}` : undefined;
    const requestHash = getOrderRequestHash(data);
    if (scopedIdempotencyKey) {
      const priorRequest = await prisma.idempotencyKey.findUnique({ where: { key: scopedIdempotencyKey } });
      if (priorRequest && priorRequest.expiresAt > new Date()) {
        const priorResponse = getIdempotencyResponse(priorRequest.response);
        if (priorResponse.requestHash && priorResponse.requestHash !== requestHash) {
          throw new ConflictError('This idempotency key was already used with a different order request');
        }
        if (priorResponse.orderId) {
          const priorOrder = await prisma.order.findFirst({ where: { id: priorResponse.orderId, userId }, include: { items: true } });
          if (priorOrder) return priorOrder;
        }
        throw new ConflictError('An order request with this idempotency key is already being processed');
      }
      if (priorRequest) {
        await prisma.idempotencyKey.deleteMany({ where: { key: scopedIdempotencyKey } });
      }
    }

    let cart: any;
    let orderItems: any[];
    if (data.productId) {
      // Buy Now uses the selected product directly and leaves the customer's cart untouched.
      cart = await cartService.getOrCreateCart(userId, undefined);
      const product = await prisma.product.findFirst({
        where: { id: data.productId, deletedAt: null, status: 'ACTIVE' },
        include: { inventory: true, images: { where: { isPrimary: true }, take: 1 } },
      });
      if (!product) throw new NotFoundError('Available product', data.productId);
      const quantity = data.quantity || 1;
      const availableQuantity = (product.inventory?.quantity || 0) - (product.inventory?.reservedQuantity || 0);
      if (product.inventory?.trackQuantity && !product.inventory.allowBackorder && availableQuantity < quantity) {
        throw new ConflictError(`Only ${availableQuantity} items available in stock`);
      }
      orderItems = [{ productId: product.id, product, quantity, unitPrice: product.price }];
    } else {
      const cartValidation = await cartService.validateCartForCheckout(userId, undefined);
      if (!cartValidation.valid) {
        throw new ValidationError('Cart validation failed', { errors: cartValidation.errors });
      }
      cart = cartValidation.cart;
      orderItems = cart.items;
    }
    if (orderItems.length === 0) {
      throw new ValidationError('Cart is empty');
    }

    // Get addresses
    const shippingAddress = await prisma.address.findFirst({
      where: { id: data.shippingAddressId, userId },
    });
    if (!shippingAddress) {
      throw new NotFoundError('Shipping address', data.shippingAddressId);
    }

    const billingAddressId = data.billingAddressId || data.shippingAddressId;
    const billingAddress = await prisma.address.findFirst({
      where: { id: billingAddressId, userId },
    });
    if (!billingAddress) {
      throw new NotFoundError('Billing address', billingAddressId);
    }

    // Validate and apply coupon if provided
    let coupon = null;
    let discountAmount = 0;
    if (data.couponCode && !data.productId) {
      const couponResult = await cartService.applyCoupon(userId, undefined, data.couponCode);
      coupon = couponResult.coupon;
      discountAmount = couponResult.discountAmount;
    }

    // Calculate totals
    const subtotal = orderItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0);
    const taxRate = 0.08; // 8% tax
    const taxAmount = Math.round(subtotal * taxRate * 100) / 100;
    const shippingAmount = subtotal >= 100 ? 0 : 9.99;
    const total = subtotal + taxAmount + shippingAmount - discountAmount;

    // Create order with transaction
    let order: Order;
    try {
      order = await prisma.$transaction(async (tx) => {
      if (scopedIdempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            key: scopedIdempotencyKey,
            response: { requestHash },
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }

      // Claim limited coupons before locking inventory rows. Keeping one lock
      // order across competing checkouts avoids coupon/inventory deadlocks.
      if (coupon) {
        const now = new Date();
        const claimedCouponUse = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            isActive: true,
            startsAt: { lte: now },
            expiresAt: { gte: now },
            ...(coupon.usageLimit ? { usageCount: { lt: coupon.usageLimit } } : {}),
          },
          data: { usageCount: { increment: 1 } },
        });
        if (claimedCouponUse.count !== 1) {
          throw new ConflictError('Coupon is no longer available');
        }

        if (coupon.userUsageLimit) {
          const userUsage = await tx.couponUsage.count({ where: { couponId: coupon.id, userId } });
          if (userUsage >= coupon.userUsageLimit) {
            throw new ConflictError('You have reached the usage limit for this coupon');
          }
        }
      }

      // Create order
      const createdOrder = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          user: { connect: { id: userId } },
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PENDING,
          subtotal,
          taxAmount,
          shippingAmount,
          discountAmount,
          total,
          currency: 'USD',
          shippingAddress: {
            firstName: shippingAddress.firstName,
            lastName: shippingAddress.lastName,
            company: shippingAddress.company,
            street: shippingAddress.street,
            street2: shippingAddress.street2,
            city: shippingAddress.city,
            state: shippingAddress.state,
            postalCode: shippingAddress.postalCode,
            country: shippingAddress.country,
            phone: shippingAddress.phone,
          },
          billingAddress: {
            firstName: billingAddress.firstName,
            lastName: billingAddress.lastName,
            company: billingAddress.company,
            street: billingAddress.street,
            street2: billingAddress.street2,
            city: billingAddress.city,
            state: billingAddress.state,
            postalCode: billingAddress.postalCode,
            country: billingAddress.country,
            phone: billingAddress.phone,
          },
          ...(coupon ? { coupon: { connect: { id: coupon.id } } } : {}),
          ...(data.notes ? { notes: data.notes } : {}),
          items: {
            create: orderItems.map(item => ({
              productId: item.productId,
              productName: item.product.name,
              productSku: item.product.sku,
              productSnapshot: {
                name: item.product.name,
                sku: item.product.sku,
                description: item.product.description,
                images: item.product.images,
              },
              quantity: item.quantity,
              unitPrice: Number(item.unitPrice),
              totalPrice: Number(item.unitPrice) * item.quantity,
              taxAmount: Math.round(Number(item.unitPrice) * item.quantity * taxRate * 100) / 100,
              discountAmount: 0,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      // Reserve inventory for each item
      for (const item of orderItems) {
        const reserved = await productService.reserveInventory(item.productId, item.quantity, tx);
        if (!reserved) {
          throw new ConflictError(`Insufficient stock for ${item.product.name}`);
        }
      }

      // Record coupon usage
      if (coupon) {
        await tx.couponUsage.create({
          data: {
            couponId: coupon.id,
            userId,
            orderId: createdOrder.id,
          },
        });
      }

      // Buy Now never mutates the cart. Regular checkout clears purchased items.
      if (!data.productId) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }

      if (scopedIdempotencyKey) {
        await tx.idempotencyKey.update({
          where: { key: scopedIdempotencyKey },
          data: { response: { orderId: createdOrder.id, requestHash } },
        });
      }

      return createdOrder;
      });
    } catch (error) {
      if (scopedIdempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const priorRequest = await prisma.idempotencyKey.findUnique({ where: { key: scopedIdempotencyKey } });
        const priorResponse = getIdempotencyResponse(priorRequest?.response ?? null);
        if (priorRequest && priorRequest.expiresAt > new Date() && priorResponse.requestHash && priorResponse.requestHash !== requestHash) {
          throw new ConflictError('This idempotency key was already used with a different order request');
        }
        if (priorRequest && priorRequest.expiresAt > new Date() && priorResponse.orderId) {
          const priorOrder = await prisma.order.findFirst({ where: { id: priorResponse.orderId, userId }, include: { items: true } });
          if (priorOrder) return priorOrder;
        }
        if (!priorRequest || priorRequest.expiresAt <= new Date()) {
          throw new ConflictError('Order request could not be safely replayed; retry with a new idempotency key');
        }
        throw new ConflictError('An order request with this idempotency key is already being processed');
      }
      throw error;
    }

    // Emit order created event
    eventEmitter.emit(EVENTS.ORDER_CREATED, { orderId: order.id, userId }).catch(() => {});

    logger.info('Order created', { orderId: order.id, orderNumber: order.orderNumber, userId });
    return order;
  },

  // Cancel order
  async cancelOrder(userId: string, orderId: string, reason: string, userRole: string): Promise<Order> {
    const order = await this.getOrderById(userId, orderId, userRole);
    if (!order) {
      throw new NotFoundError('Order', orderId);
    }

    // Check if order can be cancelled
    const cancellableStatuses: OrderStatus[] = [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING];
    if (!cancellableStatuses.includes(order.status)) {
      throw new ValidationError(`Order cannot be cancelled in ${order.status} status`);
    }

    const cancelledOrder = await prisma.$transaction(async (tx) => {
      const shouldVoidPayment = order.paymentStatus === PaymentStatus.PENDING || order.paymentStatus === PaymentStatus.AUTHORIZED;
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: order.status, paymentStatus: order.paymentStatus },
        data: {
          status: OrderStatus.CANCELLED,
          ...(shouldVoidPayment ? { paymentStatus: PaymentStatus.VOIDED } : {}),
          cancelledAt: new Date(),
          cancelledReason: reason,
        },
      });
      if (changed.count !== 1) throw new ConflictError('Order status changed; reload and try again');

      // Captured orders have already consumed their reservation. For unpaid orders,
      // release the reservation in the same transaction as cancellation.
      if (order.paymentStatus === PaymentStatus.PENDING || order.paymentStatus === PaymentStatus.AUTHORIZED) {
        for (const item of order.items) {
          await productService.releaseInventory(item.productId, item.quantity, tx);
        }
        await tx.payment.updateMany({
          where: { orderId, status: { in: [PaymentStatus.PENDING, PaymentStatus.AUTHORIZED] } },
          data: { status: PaymentStatus.VOIDED },
        });
      }

      // If payment was captured, initiate refund
      if (order.paymentStatus === PaymentStatus.CAPTURED) {
        const payment = await tx.payment.findFirst({
          where: { orderId, status: PaymentStatus.CAPTURED },
        });
        if (payment) {
          await tx.refund.create({
            data: {
              paymentId: payment.id,
              orderId,
              amount: payment.amount,
              reason: 'Order cancelled by customer',
              status: 'PENDING',
            },
          });
        }
      }

      return tx.order.findUniqueOrThrow({ where: { id: orderId } });
    });

    // Emit event
    eventEmitter.emit(EVENTS.ORDER_CANCELLED, { orderId, userId, reason }).catch(() => {});

    logger.info('Order cancelled', { orderId, userId });
    return cancelledOrder;
  },

  // Request refund
  async requestRefund(userId: string, orderId: string): Promise<any> {
    const order = await this.getOrderById(userId, orderId, 'CUSTOMER');
    if (!order) {
      throw new NotFoundError('Order', orderId);
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new ValidationError('Refunds can only be requested for delivered orders');
    }
    if (!order.deliveredAt || Date.now() - order.deliveredAt.getTime() > REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
      throw new ValidationError(`Refund requests must be submitted within ${REFUND_WINDOW_DAYS} days of delivery.`);
    }

    if (order.paymentStatus !== PaymentStatus.CAPTURED && order.paymentStatus !== PaymentStatus.PARTIALLY_REFUNDED) {
      throw new ValidationError('No captured payment to refund');
    }

    const payment = await prisma.payment.findFirst({
      where: { orderId, status: PaymentStatus.CAPTURED },
    });
    if (!payment) {
      throw new NotFoundError('Payment');
    }

    let refund;
    try {
      refund = await prisma.$transaction(async (tx) => {
        const existingRefund = await tx.refund.findFirst({
          where: { orderId, status: { in: ['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED'] } },
        });
        if (existingRefund) throw new ConflictError('Refund already requested or processed');

        const created = await tx.refund.create({
          data: {
            paymentId: payment.id,
            orderId,
            amount: payment.amount,
            reason: 'Customer requested refund',
            status: 'PENDING',
          },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'REFUND_REQUESTED',
            entity: 'Refund',
            entityId: created.id,
            newValues: { orderId, paymentId: payment.id, amount: payment.amount.toString() },
          },
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictError('Refund request changed concurrently; reload the order and try again');
      }
      throw error;
    }

    logger.info('Refund requested', { orderId, refundId: refund.id, userId });
    return refund;
  },

  async listRefundRequests(page = 1, limit = 20) {
    const where: Prisma.RefundWhereInput = {};
    const [refunds, total] = await Promise.all([
      prisma.refund.findMany({
        where,
        include: {
          order: { select: { id: true, orderNumber: true, status: true, user: { select: { id: true, email: true, firstName: true, lastName: true } } } },
          payment: { select: { id: true, provider: true, status: true, currency: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.refund.count({ where }),
    ]);
    return {
      data: refunds,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit), hasNext: page < Math.ceil(total / limit), hasPrev: page > 1 },
    };
  },

  async reviewRefundRequest(refundId: string, adminUserId: string, action: 'APPROVE' | 'REJECT', reason?: string) {
    const refund = await prisma.refund.findUnique({
      where: { id: refundId },
      include: { payment: true, order: { include: { items: true } } },
    });
    if (!refund) throw new NotFoundError('Refund', refundId);
    if (refund.status !== RefundStatus.PENDING) throw new ConflictError('This refund request has already been reviewed');

    if (action === 'REJECT') {
      return prisma.$transaction(async (tx) => {
        const changed = await tx.refund.updateMany({ where: { id: refundId, status: RefundStatus.PENDING }, data: { status: RefundStatus.REJECTED, reason: reason || refund.reason, processedAt: new Date() } });
        if (!changed.count) throw new ConflictError('This refund request has already been reviewed');
        const updated = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
        await tx.auditLog.create({ data: {
          userId: adminUserId, action: 'REFUND_REJECTED', entity: 'Refund', entityId: refundId,
          oldValues: { status: refund.status }, newValues: { status: RefundStatus.REJECTED, reason: reason || refund.reason },
        } });
        await tx.notification.create({
          data: {
            userId: refund.order.userId,
            type: NotificationType.REFUND_PROCESSED,
            title: 'Refund request reviewed',
            message: `Your refund request for order ${refund.order.orderNumber} was not approved. ${reason || refund.reason}`,
            data: { orderId: refund.orderId, refundId, status: RefundStatus.REJECTED },
          },
        });
        return updated;
      });
    }

    if (refund.payment.provider !== PaymentProvider.MOCK) {
      throw new ValidationError('Only locally simulated payments can be approved in this project.');
    }
    if (refund.payment.status !== PaymentStatus.CAPTURED && refund.payment.status !== PaymentStatus.PARTIALLY_REFUNDED) {
      throw new ValidationError('The payment is not in a refundable state.');
    }

    return prisma.$transaction(async (tx) => {
      const changed = await tx.refund.updateMany({ where: { id: refundId, status: RefundStatus.PENDING }, data: { status: RefundStatus.COMPLETED, processedAt: new Date() } });
      if (!changed.count) throw new ConflictError('This refund request has already been reviewed');
      const updatedRefund = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
      await tx.payment.update({ where: { id: refund.paymentId }, data: { status: PaymentStatus.REFUNDED } });
      await tx.order.update({ where: { id: refund.orderId }, data: { status: OrderStatus.REFUNDED, paymentStatus: PaymentStatus.REFUNDED } });
      await tx.auditLog.create({ data: {
        userId: adminUserId, action: 'REFUND_APPROVED', entity: 'Refund', entityId: refundId,
        oldValues: { status: refund.status, paymentStatus: refund.payment.status, orderStatus: refund.order.status },
        newValues: { status: RefundStatus.COMPLETED, paymentStatus: PaymentStatus.REFUNDED, orderStatus: OrderStatus.REFUNDED },
      } });
      await tx.notification.create({
        data: {
          userId: refund.order.userId,
          type: NotificationType.REFUND_PROCESSED,
          title: 'Refund processed',
          message: `Your refund for order ${refund.order.orderNumber} was approved and processed.`,
          data: { orderId: refund.orderId, refundId, status: RefundStatus.COMPLETED },
        },
      });
      return updatedRefund;
    });
  },

  // Admin: List all orders
  async listAllOrders(params: {
    page: number;
    limit: number;
    status?: string;
    userId?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<PaginatedResponse<Order>> {
    const { page, limit, status, userId, startDate, endDate } = params;

    const where: Prisma.OrderWhereInput = {};
    if (status) where.status = status as OrderStatus;
    if (userId) where.userId = userId;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          items: { select: { id: true, productName: true, quantity: true, totalPrice: true } },
          payments: { select: { id: true, status: true, amount: true, provider: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  // Admin: Update order status
  async updateOrderStatus(orderId: string, status: OrderStatus, notes?: string): Promise<Order> {
    // Validate status transition
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      [OrderStatus.CONFIRMED]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
      [OrderStatus.PROCESSING]: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
      [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED],
      [OrderStatus.DELIVERED]: [],
      [OrderStatus.CANCELLED]: [],
      [OrderStatus.REFUNDED]: [],
      [OrderStatus.PARTIALLY_REFUNDED]: [],
    };

    const updateData: Prisma.OrderUpdateInput = { status };
    if (status === OrderStatus.SHIPPED) updateData.shippedAt = new Date();
    if (status === OrderStatus.DELIVERED) updateData.deliveredAt = new Date();
    if (notes) updateData.notes = notes;

    const { previousStatus, updated } = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!current) throw new NotFoundError('Order', orderId);
      if (!validTransitions[current.status]?.includes(status)) {
        throw new ValidationError(`Invalid status transition from ${current.status} to ${status}`);
      }
      if (status === OrderStatus.CONFIRMED && current.paymentStatus !== PaymentStatus.CAPTURED) {
        throw new ValidationError('An order cannot be confirmed until its payment is captured.');
      }
      const shouldReleaseInventory = status === OrderStatus.CANCELLED &&
        (current.paymentStatus === PaymentStatus.PENDING || current.paymentStatus === PaymentStatus.AUTHORIZED);
      if (shouldReleaseInventory) updateData.paymentStatus = PaymentStatus.VOIDED;

      const changed = await tx.order.updateMany({
        where: { id: orderId, status: current.status, paymentStatus: current.paymentStatus },
        data: updateData,
      });
      if (changed.count !== 1) throw new ConflictError('Order status changed; reload and try again');
      if (shouldReleaseInventory) {
        for (const item of current.items) {
          await productService.releaseInventory(item.productId, item.quantity, tx);
        }
        await tx.payment.updateMany({
          where: { orderId, status: { in: [PaymentStatus.PENDING, PaymentStatus.AUTHORIZED] } },
          data: { status: PaymentStatus.VOIDED },
        });
      } else if (status === OrderStatus.CANCELLED && current.paymentStatus === PaymentStatus.CAPTURED) {
        const payment = await tx.payment.findFirst({ where: { orderId, status: PaymentStatus.CAPTURED } });
        if (payment) {
          await tx.refund.create({
            data: { paymentId: payment.id, orderId, amount: payment.amount, reason: 'Order cancelled by admin', status: RefundStatus.PENDING },
          });
        }
      }
      return {
        previousStatus: current.status,
        updated: await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: { items: true, user: { select: { id: true, email: true } } },
        }),
      };
    });

    // Emit events
    if (status === OrderStatus.CONFIRMED) {
      eventEmitter.emit(EVENTS.ORDER_CONFIRMED, { orderId, userId: updated.userId }).catch(() => {});
    } else if (status === OrderStatus.SHIPPED) {
      eventEmitter.emit(EVENTS.ORDER_SHIPPED, { orderId, userId: updated.userId }).catch(() => {});
    } else if (status === OrderStatus.DELIVERED) {
      eventEmitter.emit(EVENTS.ORDER_DELIVERED, { orderId, userId: updated.userId }).catch(() => {});
    } else if (status === OrderStatus.CANCELLED) {
      eventEmitter.emit(EVENTS.ORDER_CANCELLED, { orderId, userId: updated.userId, reason: notes || 'Order cancelled by admin' }).catch(() => {});
    }

    logger.info('Order status updated', { orderId, from: previousStatus, to: status });
    return updated;
  },
};
