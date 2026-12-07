import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@ecommerce/infrastructure', () => ({
  logger: { info: vi.fn(), error: vi.fn() },
  prisma: {
    order: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    review: { findMany: vi.fn(), count: vi.fn() },
    wishlist: { findMany: vi.fn(), upsert: vi.fn() },
    product: { findFirst: vi.fn() },
  },
}));

import { prisma } from '@ecommerce/infrastructure';
import { userService } from '../../src/modules/users/user.service';
import { orderService } from '../../src/modules/orders/order.service';

const orderFindMany = vi.mocked(prisma.order.findMany);
const orderFindFirst = vi.mocked(prisma.order.findFirst);
const reviewFindMany = vi.mocked(prisma.review.findMany);
const wishlistFindMany = vi.mocked(prisma.wishlist.findMany);
const wishlistUpsert = vi.mocked(prisma.wishlist.upsert);

describe('customer history query payloads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    orderFindMany.mockResolvedValue([] as never);
    orderFindFirst.mockResolvedValue(null);
    vi.mocked(prisma.order.count).mockResolvedValue(0);
    reviewFindMany.mockResolvedValue([] as never);
    vi.mocked(prisma.review.count).mockResolvedValue(0);
    wishlistFindMany.mockResolvedValue([] as never);
    wishlistUpsert.mockResolvedValue({} as never);
  });

  it('loads only the primary product image in customer order history', async () => {
    await orderService.listOrders('customer-1', { page: 1, limit: 20 });

    expect(orderFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        items: expect.objectContaining({
          include: expect.objectContaining({
            product: expect.objectContaining({
              select: expect.objectContaining({ images: { where: { isPrimary: true }, take: 1 } }),
            }),
          }),
        }),
      }),
    }));
  });

  it('limits payment and refund fields returned by order detail', async () => {
    await orderService.getOrderById('customer-1', 'order-1', 'CUSTOMER');

    expect(orderFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1', userId: 'customer-1' },
      include: expect.objectContaining({
        payments: { select: { id: true, amount: true, currency: true, status: true, method: true, capturedAt: true, createdAt: true } },
        refunds: { select: { id: true, amount: true, reason: true, status: true, processedAt: true, createdAt: true } },
      }),
    }));
  });

  it('loads only the primary product image in user review history', async () => {
    await userService.getReviews('customer-1', { page: 1, limit: 20 });

    expect(reviewFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        product: expect.objectContaining({
          select: expect.objectContaining({ images: { where: { isPrimary: true }, take: 1 } }),
        }),
      }),
    }));
  });

  it('loads only the primary product image in the wishlist', async () => {
    await userService.getWishlist('customer-1');

    expect(wishlistFindMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        product: expect.objectContaining({
          select: expect.objectContaining({ images: { where: { isPrimary: true }, take: 1 } }),
        }),
      }),
    }));
  });

  it('returns only wishlist product-card fields after adding an item', async () => {
    vi.mocked(prisma.product.findFirst).mockResolvedValue({ id: 'product-1' } as never);

    await userService.addWishlistItem('customer-1', 'product-1');

    expect(wishlistUpsert).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        product: expect.objectContaining({
          select: expect.objectContaining({
            id: true,
            name: true,
            slug: true,
            price: true,
            compareAtPrice: true,
            images: { where: { isPrimary: true }, take: 1 },
          }),
        }),
      }),
    }));
  });
});
