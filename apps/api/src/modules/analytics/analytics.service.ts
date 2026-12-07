import { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';

export const analyticsService = {
  async overview(days: number) {
    const now = new Date();
    const dayInMs = 24 * 60 * 60 * 1000;
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const from = new Date(todayStart.getTime() - (days - 1) * dayInMs);
    const dateWhere = { gte: from, lte: now };
    const [revenue, periodOrders, totalOrders, customers, products, pendingOrders, recentOrders, dailyRows, topProducts] = await Promise.all([
      prisma.order.aggregate({ where: { deletedAt: null, paymentStatus: PaymentStatus.CAPTURED, createdAt: dateWhere }, _sum: { total: true } }),
      prisma.order.count({ where: { deletedAt: null, createdAt: dateWhere } }),
      prisma.order.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null, role: 'CUSTOMER' } }),
      prisma.product.count({ where: { deletedAt: null, status: 'ACTIVE' } }),
      prisma.order.count({ where: { deletedAt: null, status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PROCESSING] } } }),
      prisma.order.findMany({
        where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 8,
        select: { id: true, orderNumber: true, total: true, currency: true, status: true, createdAt: true, user: { select: { firstName: true, lastName: true, email: true } } },
      }),
      prisma.$queryRaw<Array<{ day: Date; revenue: Prisma.Decimal; orderCount: bigint }>>(Prisma.sql`
        SELECT DATE(createdAt) AS day, SUM(total) AS revenue, COUNT(*) AS orderCount
        FROM orders
        WHERE deletedAt IS NULL AND paymentStatus = ${PaymentStatus.CAPTURED} AND createdAt >= ${from} AND createdAt <= ${now}
        GROUP BY DATE(createdAt)
        ORDER BY day ASC
      `),
      prisma.orderItem.groupBy({
        by: ['productId', 'productName'],
        where: { order: { deletedAt: null, paymentStatus: PaymentStatus.CAPTURED, createdAt: dateWhere } },
        _sum: { quantity: true, totalPrice: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 5,
      }),
    ]);

    const salesByDate = new Map(dailyRows.map((row) => [new Date(row.day).toISOString().slice(0, 10), { revenue: Number(row.revenue), orders: Number(row.orderCount) }]));
    const dailySales = Array.from({ length: days }, (_, index) => {
      const day = new Date(from.getTime() + index * dayInMs);
      const key = day.toISOString().slice(0, 10);
      return { date: key, ...(salesByDate.get(key) || { revenue: 0, orders: 0 }) };
    });

    return {
      periodDays: days,
      from,
      to: now,
      summary: { revenue: Number(revenue._sum.total || 0), periodOrders, totalOrders, customers, activeProducts: products, pendingOrders },
      dailySales,
      topProducts: topProducts.map((item) => ({ productId: item.productId, name: item.productName, unitsSold: item._sum.quantity || 0, revenue: Number(item._sum.totalPrice || 0) })),
      recentOrders,
    };
  },
};
