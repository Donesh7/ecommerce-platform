import { prisma } from '@ecommerce/infrastructure';
import { NotFoundError, ValidationError } from '@ecommerce/shared-types';

export const reviewService = {
  async listProductReviews(productId: string, page: number, limit: number) {
    const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
    if (!product) throw new NotFoundError('Product', productId);
    const where = { productId, isApproved: true };
    const [reviews, total, aggregate] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, firstName: true, lastName: true } } },
      }),
      prisma.review.count({ where }),
      prisma.review.aggregate({ where, _avg: { rating: true } }),
    ]);
    return {
      data: reviews,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit), averageRating: aggregate._avg.rating || 0 },
    };
  },

  async createReview(userId: string, data: {
    productId: string;
    orderId?: string;
    rating: number;
    title?: string;
    comment?: string;
    images?: string[];
  }) {
    const product = await prisma.product.findFirst({ where: { id: data.productId, deletedAt: null, status: 'ACTIVE' } });
    if (!product) throw new NotFoundError('Product', data.productId);

    let isVerifiedPurchase = false;
    if (data.orderId) {
      const orderItem = await prisma.orderItem.findFirst({
        where: { orderId: data.orderId, productId: data.productId, order: { userId, paymentStatus: 'CAPTURED' } },
        select: { id: true },
      });
      if (!orderItem) throw new ValidationError('The selected order does not contain this purchased product');
      isVerifiedPurchase = true;
    }

    return prisma.review.upsert({
      where: { productId_userId: { productId: data.productId, userId } },
      update: {
        orderId: data.orderId,
        rating: data.rating,
        title: data.title,
        comment: data.comment,
        images: data.images || [],
        isVerifiedPurchase,
        isApproved: true,
      },
      create: {
        productId: data.productId,
        userId,
        orderId: data.orderId,
        rating: data.rating,
        title: data.title,
        comment: data.comment,
        images: data.images || [],
        isVerifiedPurchase,
        isApproved: true,
      },
      include: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
  },
};
