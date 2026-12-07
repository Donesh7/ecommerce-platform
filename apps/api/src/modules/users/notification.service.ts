import { NotificationType, UserRole } from '@prisma/client';
import { eventEmitter, EVENTS, logger, prisma } from '@ecommerce/infrastructure';

let handlersRegistered = false;

type OrderEvent = { orderId?: string; userId?: string; reason?: string };

async function notifyOrder(event: unknown, type: NotificationType, title: string, messageFor: (orderNumber: string, event: OrderEvent) => string) {
  const data = (event || {}) as OrderEvent;
  if (!data.orderId) return;
  const order = await prisma.order.findUnique({ where: { id: data.orderId }, select: { orderNumber: true, userId: true } });
  const userId = data.userId || order?.userId;
  if (!order || !userId) return;

  await prisma.notification.create({
    data: {
      userId,
      type,
      title,
      message: messageFor(order.orderNumber, data),
      data: { orderId: data.orderId, orderNumber: order.orderNumber },
    },
  });
}

export function registerNotificationHandlers(): void {
  if (handlersRegistered) return;
  handlersRegistered = true;

  eventEmitter.on(EVENTS.ORDER_CONFIRMED, (event) =>
    notifyOrder(event, NotificationType.ORDER_CONFIRMED, 'Order confirmed', (number) => `Payment is confirmed for order ${number}.`));
  eventEmitter.on(EVENTS.ORDER_SHIPPED, (event) =>
    notifyOrder(event, NotificationType.ORDER_SHIPPED, 'Order shipped', (number) => `Order ${number} has shipped.`));
  eventEmitter.on(EVENTS.ORDER_DELIVERED, (event) =>
    notifyOrder(event, NotificationType.ORDER_DELIVERED, 'Order delivered', (number) => `Order ${number} has been delivered.`));
  eventEmitter.on(EVENTS.ORDER_CANCELLED, (event) =>
    notifyOrder(event, NotificationType.ORDER_CANCELLED, 'Order cancelled', (number, data) => `Order ${number} was cancelled${data.reason ? `: ${data.reason}` : '.'}`));
  eventEmitter.on(EVENTS.PAYMENT_FAILED, (event) =>
    notifyOrder(event, NotificationType.PAYMENT_FAILED, 'Payment unsuccessful', (number) => `Payment was not completed for order ${number}. You can retry from your orders.`));

  eventEmitter.on(EVENTS.INVENTORY_LOW_STOCK, async (event) => {
    const data = (event || {}) as { productId?: string; quantity?: number; threshold?: number };
    if (!data.productId) return;
    const [product, admins] = await Promise.all([
      prisma.product.findUnique({ where: { id: data.productId }, select: { name: true } }),
      prisma.user.findMany({
        where: { role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] }, status: 'ACTIVE', deletedAt: null },
        select: { id: true },
      }),
    ]);
    if (!product || !admins.length) return;
    await prisma.notification.createMany({
      data: admins.map(({ id }) => ({
        userId: id,
        type: NotificationType.LOW_STOCK,
        title: 'Low stock alert',
        message: `${product.name} has ${data.quantity ?? 0} units remaining (alert threshold: ${data.threshold ?? 0}).`,
        data: { productId: data.productId, quantity: data.quantity ?? 0, threshold: data.threshold ?? 0 },
      })),
    });
  });

  logger.info('In-app notification handlers registered');
}
