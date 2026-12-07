// Payment Service - Core payment logic with provider pattern

import { Payment, PaymentStatus, PaymentProvider, OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { eventEmitter, EVENTS } from '@ecommerce/infrastructure';
import { productService } from '../products/product.service';
import { config } from '@ecommerce/config';
import { NotFoundError, ValidationError, AuthorizationError, ConflictError } from '@ecommerce/shared-types';
import { PaginatedResponse } from '@ecommerce/shared-types';
import { randomBytes } from 'crypto';

// ============================================
// Payment Provider Interface
// ============================================

interface PaymentProviderInterface {
  createPayment(data: {
    orderId: string;
    amount: number;
  }): Promise<{ paymentId: string }>;

  verifyPayment(data: {
    paymentId: string;
    orderId: string;
    signature?: string;
    payload?: any;
  }): Promise<{ verified: boolean; status: PaymentStatus; metadata?: any }>;

}

// ============================================
// Mock Payment Provider (for local development)
// ============================================

class MockPaymentProvider implements PaymentProviderInterface {
  async createPayment(data: { orderId: string; amount: number }) {
    // The durable payment record is created by paymentService after this call.
    // Provider IDs remain unique across retries and don't rely on process memory.
    return { paymentId: `local_${data.orderId}_${randomBytes(16).toString('hex')}` };
  }

  async verifyPayment(data: { paymentId: string; orderId: string }) {
    const expectedPrefix = `local_${data.orderId}_`;
    const nonce = data.paymentId.startsWith(expectedPrefix) ? data.paymentId.slice(expectedPrefix.length) : '';
    if (!/^[a-f0-9]{32}$/.test(nonce)) {
      return { verified: false, status: PaymentStatus.FAILED };
    }
    return { verified: true, status: PaymentStatus.CAPTURED };
  }
}

// ============================================
// ============================================
// Payment Provider Factory
// ============================================

const mockProvider = new MockPaymentProvider();

function getProvider(provider: PaymentProvider): PaymentProviderInterface {
  if (provider !== PaymentProvider.MOCK) {
    throw new ValidationError('This build supports only the local checkout payment interface.');
  }
  return mockProvider;
}

// ============================================
// Payment Service
// ============================================

export const paymentService = {
  // Create payment for order
  async createPayment(userId: string, data: {
    orderId: string;
    provider: PaymentProvider;
  }): Promise<Payment> {
    // Verify order exists and belongs to user
    const order = await prisma.order.findUnique({
      where: { id: data.orderId },
      include: { items: true },
    });

    if (!order) {
      throw new NotFoundError('Order', data.orderId);
    }

    if (order.userId !== userId) {
      throw new AuthorizationError('Order does not belong to user');
    }

    if (order.paymentStatus === PaymentStatus.CAPTURED) {
      throw new ValidationError('Order already paid');
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new ValidationError('Only pending orders can be paid.');
    }

    // Check for existing pending payment
    const existingPayment = await prisma.payment.findFirst({
      where: { orderId: data.orderId, status: PaymentStatus.PENDING },
    });
    if (existingPayment) {
      if (existingPayment.provider !== data.provider) {
        throw new ConflictError('A payment from another provider is already in progress for this order');
      }
      return existingPayment;
    }

    const providerInstance = getProvider(data.provider);
    const paymentResult = await providerInstance.createPayment({
      orderId: data.orderId,
      amount: Number(order.total),
    });

    const payment = await prisma.$transaction(async (tx) => {
      const currentOrder = await tx.order.findUnique({ where: { id: data.orderId }, include: { items: true } });
      if (!currentOrder || currentOrder.userId !== userId) throw new NotFoundError('Order', data.orderId);
      if (currentOrder.status !== OrderStatus.PENDING || currentOrder.paymentStatus === PaymentStatus.CAPTURED) {
        throw new ConflictError('Order is no longer awaiting payment.');
      }
      const pendingPayment = await tx.payment.findFirst({ where: { orderId: data.orderId, status: PaymentStatus.PENDING } });
      if (pendingPayment) {
        if (pendingPayment.provider !== data.provider) {
          throw new ConflictError('A payment from another provider is already in progress for this order');
        }
        return pendingPayment;
      }

      // Failed attempts release stock. Reacquire it transactionally before a retry.
      if (currentOrder.paymentStatus === PaymentStatus.FAILED) {
        for (const item of currentOrder.items) {
          const reserved = await productService.reserveInventory(item.productId, item.quantity, tx);
          if (!reserved) throw new ConflictError(`Insufficient stock for ${item.productName}`);
        }
        const changed = await tx.order.updateMany({
          where: { id: currentOrder.id, status: OrderStatus.PENDING, paymentStatus: PaymentStatus.FAILED },
          data: { paymentStatus: PaymentStatus.PENDING },
        });
        if (changed.count !== 1) throw new ConflictError('Order status changed; reload and try again.');
      }

      return tx.payment.create({
        data: {
          orderId: data.orderId,
          provider: data.provider,
          providerPaymentId: paymentResult.paymentId,
          amount: Number(currentOrder.total),
          currency: currentOrder.currency,
          status: PaymentStatus.PENDING,
        },
      });
    });

    logger.info('Payment created', { paymentId: payment.id, orderId: data.orderId, provider: data.provider });
    return payment;
  },

  // Get payment by ID
  async getPayment(userId: string, paymentId: string, userRole: string): Promise<Payment | null> {
    const where: Prisma.PaymentWhereInput = { id: paymentId };
    if (userRole === 'CUSTOMER') {
      where.order = { userId };
    }

    return prisma.payment.findFirst({
      where,
      include: {
        order: { select: { id: true, orderNumber: true, userId: true } },
        refunds: true,
      },
    });
  },

  // Verify payment (webhook or callback)
  async verifyPayment(data: {
    userId: string;
    provider: PaymentProvider;
    paymentId: string;
    orderId: string;
    signature?: string;
    payload?: any;
    internalPaymentId?: string;
  }): Promise<{ verified: boolean; status: PaymentStatus }> {
    const payment = await prisma.payment.findFirst({
      where: {
        ...(data.internalPaymentId ? { id: data.internalPaymentId } : {}),
        providerPaymentId: data.paymentId,
        orderId: data.orderId,
        provider: data.provider,
        order: { userId: data.userId },
      },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundError('Payment');
    }

    if (payment.status === PaymentStatus.CAPTURED) {
      return { verified: true, status: PaymentStatus.CAPTURED };
    }

    const providerInstance = getProvider(data.provider);
    const result = await providerInstance.verifyPayment({
      paymentId: data.paymentId,
      orderId: data.orderId,
      signature: data.signature,
      payload: data.payload,
    });

    if (result.verified && result.status === PaymentStatus.CAPTURED) {
      await this.confirmPayment(payment.id);
    }

    return result;
  },

  // Confirm payment (mark as captured)
  async confirmPayment(paymentId: string): Promise<Payment> {
    const { payment, capturedNow, lowStockAlerts } = await prisma.$transaction(async (tx) => {
      const existing = await tx.payment.findUnique({ where: { id: paymentId } });
      if (!existing) throw new NotFoundError('Payment', paymentId);
      if (existing.status === PaymentStatus.CAPTURED) {
        return { payment: await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: { include: { items: true } } } }), capturedNow: false, lowStockAlerts: [] as { productId: string; quantity: number; threshold: number }[] };
      }
      if (existing.status !== PaymentStatus.PENDING && existing.status !== PaymentStatus.AUTHORIZED && existing.status !== PaymentStatus.FAILED) {
        throw new ValidationError(`Payment cannot be captured from ${existing.status} status.`);
      }

      const order = await tx.order.findUnique({ where: { id: existing.orderId }, include: { items: true } });
      if (!order) throw new NotFoundError('Order', existing.orderId);
      if (order.status !== OrderStatus.PENDING || (order.paymentStatus !== PaymentStatus.PENDING && order.paymentStatus !== PaymentStatus.FAILED)) {
        throw new ConflictError('Order is no longer awaiting payment.');
      }

      // A previous failed attempt released the reservation. Reacquire it before
      // capturing a retry, within the same transaction.
      if (order.paymentStatus === PaymentStatus.FAILED) {
        for (const item of order.items) {
          const reserved = await productService.reserveInventory(item.productId, item.quantity, tx);
          if (!reserved) throw new ConflictError(`Insufficient stock for ${item.productName}`);
        }
      }

      const changedPayment = await tx.payment.updateMany({
        where: { id: paymentId, status: existing.status },
        data: { status: PaymentStatus.CAPTURED, capturedAt: new Date() },
      });
      if (changedPayment.count !== 1) throw new ConflictError('Payment status changed; reload and try again.');

      const changedOrder = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING, paymentStatus: order.paymentStatus },
        data: { paymentStatus: PaymentStatus.CAPTURED, status: OrderStatus.CONFIRMED },
      });
      if (changedOrder.count !== 1) throw new ConflictError('Order status changed; reload and try again.');

      // Commit reserved stock in the same transaction as the captured payment.
      const lowStockAlerts: { productId: string; quantity: number; threshold: number }[] = [];
      for (const item of order.items) {
        const alert = await productService.confirmInventoryReservation(item.productId, item.quantity, tx);
        if (alert) lowStockAlerts.push(alert);
      }

      return {
        payment: await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { order: { include: { items: true } } } }),
        capturedNow: true,
        lowStockAlerts,
      };
    });

    if (capturedNow) {
      eventEmitter.emit(EVENTS.PAYMENT_SUCCESS, {
        paymentId,
        orderId: payment.orderId,
        amount: payment.amount,
      }).catch(() => {});
      eventEmitter.emit(EVENTS.ORDER_CONFIRMED, {
        orderId: payment.orderId,
        userId: payment.order?.userId,
      }).catch(() => {});
    }
    for (const alert of lowStockAlerts) eventEmitter.emit(EVENTS.INVENTORY_LOW_STOCK, alert).catch(() => {});

    if (capturedNow) logger.info('Payment confirmed', { paymentId, orderId: payment.orderId });
    return payment;
  },

  // Mock payment success (for testing)
  async mockPaymentSuccess(userId: string, orderId: string, paymentId?: string): Promise<Payment> {
    if (!config.payment.mock.enabled) {
      throw new ValidationError('Mock payments not enabled');
    }

    const payment = paymentId
      ? await prisma.payment.findFirst({ where: { id: paymentId, orderId, order: { userId } } })
      : await prisma.payment.findFirst({ where: { orderId, status: PaymentStatus.PENDING, order: { userId } } });

    if (!payment) {
      throw new NotFoundError('Payment');
    }

    return this.confirmPayment(payment.id);
  },

  // Mock payment failure (for testing)
  async mockPaymentFailure(userId: string, orderId: string, paymentId?: string): Promise<Payment> {
    if (!config.payment.mock.enabled) {
      throw new ValidationError('Mock payments not enabled');
    }

    const payment = paymentId
      ? await prisma.payment.findFirst({ where: { id: paymentId, orderId, order: { userId } } })
      : await prisma.payment.findFirst({ where: { orderId, status: PaymentStatus.PENDING, order: { userId } } });

    if (!payment) {
      throw new NotFoundError('Payment');
    }

    const { updated, failedNow } = await prisma.$transaction(async (tx) => {
      const currentPayment = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!currentPayment) throw new NotFoundError('Payment');
      if (currentPayment.status === PaymentStatus.FAILED) {
        return { updated: currentPayment, failedNow: false };
      }
      if (currentPayment.status !== PaymentStatus.PENDING && currentPayment.status !== PaymentStatus.AUTHORIZED) {
        throw new ConflictError(`Payment cannot fail from ${currentPayment.status} status.`);
      }
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order || order.status !== OrderStatus.PENDING || (order.paymentStatus !== PaymentStatus.PENDING && order.paymentStatus !== PaymentStatus.FAILED)) {
        throw new ConflictError('Order is no longer awaiting payment.');
      }

      const changedPayment = await tx.payment.updateMany({
        where: { id: currentPayment.id, status: currentPayment.status },
        data: { status: PaymentStatus.FAILED },
      });
      if (changedPayment.count !== 1) throw new ConflictError('Payment status changed; reload and try again.');
      const changedOrder = await tx.order.updateMany({
        where: { id: orderId, status: OrderStatus.PENDING, paymentStatus: order.paymentStatus },
        data: { paymentStatus: PaymentStatus.FAILED },
      });
      if (changedOrder.count !== 1) throw new ConflictError('Order status changed; reload and try again.');

      if (order.paymentStatus === PaymentStatus.PENDING) {
        for (const item of order.items) {
          await productService.releaseInventory(item.productId, item.quantity, tx);
        }
      }
      return { updated: await tx.payment.findUniqueOrThrow({ where: { id: currentPayment.id } }), failedNow: true };
    });

    if (failedNow) eventEmitter.emit(EVENTS.PAYMENT_FAILED, { paymentId: payment.id, orderId }).catch(() => {});

    if (failedNow) logger.info('Payment failed', { paymentId: payment.id, orderId });
    return updated;
  },

  // List user payments
  async listPayments(userId: string, params: {
    page: number;
    limit: number;
    status?: string;
  }): Promise<PaginatedResponse<Payment>> {
    const { page, limit, status } = params;

    const where: Prisma.PaymentWhereInput = {
      order: { userId },
    };
    if (status) where.status = status as PaymentStatus;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          order: { select: { id: true, orderNumber: true } },
          refunds: true,
        },
      }),
      prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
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

  // Admin: List all payments
  async listAllPayments(params: {
    page: number;
    limit: number;
    status?: string;
    provider?: string;
  }): Promise<PaginatedResponse<Payment>> {
    const { page, limit, status, provider } = params;

    const where: Prisma.PaymentWhereInput = {};
    if (status) where.status = status as PaymentStatus;
    if (provider) where.provider = provider as PaymentProvider;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          order: { select: { id: true, orderNumber: true, userId: true } },
          refunds: true,
        },
      }),
      prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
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
};
