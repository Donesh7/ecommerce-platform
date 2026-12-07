import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { prisma } from '@ecommerce/infrastructure';
import { app } from '../../src/index';
import {
  cleanupTestData,
  closeTestConnections,
  createTestAddress,
  createTestAdmin,
  createTestProduct,
  createTestUser,
  loginTestUser,
} from '../utils/test-utils';

const request = supertest(app);

describe('Checkout and Local Payment Integration Tests', () => {
  let accessToken: string;
  let userId: string;
  let adminToken: string;
  let otherCustomerToken: string;

  beforeEach(async () => {
    await cleanupTestData();
    const user = await createTestUser({ email: 'checkout-customer@example.com' });
    userId = user.id;
    await createTestAdmin();
    await createTestUser({ email: 'checkout-outsider@example.com' });
    ({ accessToken } = await loginTestUser('checkout-customer@example.com', 'Test123!'));
    ({ accessToken: adminToken } = await loginTestUser('admin@test.com', 'Test123!'));
    ({ accessToken: otherCustomerToken } = await loginTestUser('checkout-outsider@example.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('buys a product directly, captures local payment, and keeps the existing cart unchanged', async () => {
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
    };
    const shippingAddress = await createTestAddress(userId);
    const buyNowProduct = await createTestProduct({
      name: 'Buy Now Product',
      sku: 'BUY-NOW-PRODUCT',
      price: 60,
      inventoryQty: 7,
    });
    const existingCartProduct = await createTestProduct({
      name: 'Existing Cart Product',
      sku: 'EXISTING-CART-PRODUCT',
      price: 20,
      inventoryQty: 5,
    });

    await auth.post('/api/v1/cart/items')
      .send({ productId: existingCartProduct.id, quantity: 1 })
      .expect(201);

    const orderResponse = await auth.post('/api/v1/orders')
      .send({ shippingAddressId: shippingAddress.id, productId: buyNowProduct.id, quantity: 2 })
      .expect(201);
    const order = orderResponse.body.data.order;
    expect(order.items).toHaveLength(1);
    expect(order.items[0].productId).toBe(buyNowProduct.id);
    expect(order.items[0].quantity).toBe(2);

    await auth.post('/api/v1/payments')
      .send({ orderId: order.id, provider: 'MOCK', amount: 0.01, currency: 'USD' })
      .expect(400);
    await auth.post('/api/v1/payments')
      .send({ orderId: order.id, provider: 'RAZORPAY' })
      .expect(400);
    const paymentResponse = await auth.post('/api/v1/payments')
      .send({ orderId: order.id, provider: 'MOCK' })
      .expect(201);
    const paymentId = paymentResponse.body.data.payment.id as string;
    const providerPaymentId = paymentResponse.body.data.payment.providerPaymentId as string;
    expect(paymentResponse.body.data.payment.provider).toBe('MOCK');
    const retriedPaymentResponse = await auth.post('/api/v1/payments')
      .send({ orderId: order.id, provider: 'MOCK' })
      .expect(201);
    expect(retriedPaymentResponse.body.data.payment.id).toBe(paymentId);

    await auth.post('/api/v1/payments/verify')
      .send({ provider: 'MOCK', paymentId: `local_${order.id}_${'a'.repeat(32)}`, orderId: order.id, internalPaymentId: paymentId })
      .expect(404);
    const verificationResponse = await auth.post('/api/v1/payments/verify')
      .send({ provider: 'MOCK', paymentId: providerPaymentId, orderId: order.id, internalPaymentId: paymentId })
      .expect(200);
    expect(verificationResponse.body.data).toEqual({ verified: true, status: 'CAPTURED' });

    const captureResponse = await auth.post('/api/v1/payments/mock/success')
      .send({ orderId: order.id, paymentId })
      .expect(200);
    expect(captureResponse.body.data.status).toBe('CAPTURED');
    expect((await auth.get(`/api/v1/payments/${paymentId}`).expect(200)).body.data.payment.status).toBe('CAPTURED');
    const paymentList = await auth.get('/api/v1/payments?status=CAPTURED').expect(200);
    expect(paymentList.body.data.data.some((payment: { id: string }) => payment.id === paymentId)).toBe(true);
    await request.get(`/api/v1/payments/${paymentId}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .expect(404);
    await request.get('/api/v1/payments/admin/all')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);

    const confirmedOrder = await auth.get(`/api/v1/orders/${order.id}`).expect(200);
    expect(confirmedOrder.body.data.order.paymentStatus).toBe('CAPTURED');
    expect(confirmedOrder.body.data.order.status).toBe('CONFIRMED');

    let notificationsResponse;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      notificationsResponse = await auth.get('/api/v1/users/me/notifications?limit=20').expect(200);
      if (notificationsResponse.body.data.data.some((item: { type: string }) => item.type === 'ORDER_CONFIRMED')) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    expect(notificationsResponse?.body.data.data.some((item: { type: string }) => item.type === 'ORDER_CONFIRMED')).toBe(true);

    let adminNotificationsResponse;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      adminNotificationsResponse = await request.get('/api/v1/users/me/notifications?limit=20')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      if (adminNotificationsResponse.body.data.data.some((item: { type: string }) => item.type === 'LOW_STOCK')) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    expect(adminNotificationsResponse?.body.data.data.some((item: { type: string }) => item.type === 'LOW_STOCK')).toBe(true);

    const cart = await auth.get('/api/v1/cart').expect(200);
    expect(cart.body.data.cart.items).toHaveLength(1);
    expect(cart.body.data.cart.items[0].productId).toBe(existingCartProduct.id);
    expect(cart.body.data.cart.items[0].product.inventory).toBeUndefined();

    const product = await auth.get(`/api/v1/products/${buyNowProduct.id}`).expect(200);
    expect(product.body.data.product.inventory.availableQuantity).toBe(5);
    expect(product.body.data.product.inventory.reservedQuantity).toBeUndefined();
  });

  it('does not expose internal product cost through cart endpoints', async () => {
    const product = await createTestProduct({
      name: 'Cart Cost Privacy Product',
      sku: 'CART-COST-PRIVACY-PRODUCT',
      price: 39,
      inventoryQty: 3,
    });
    await prisma.product.update({ where: { id: product.id }, data: { cost: 7.5 } });
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
    };
    await auth.post('/api/v1/cart/items').send({ productId: product.id, quantity: 1 }).expect(201);

    const cart = await auth.get('/api/v1/cart').expect(200);
    expect(cart.body.data.cart.items[0].product.cost).toBeUndefined();
    expect(cart.body.data.cart.items[0].product.inventory).toBeUndefined();
    expect(cart.body.data.cart.items[0].product.price).toBe('39');
  });

  it('replays the original order for concurrent checkout requests with the same idempotency key', async () => {
    const address = await createTestAddress(userId);
    const product = await createTestProduct({
      name: 'Idempotent Checkout Product',
      sku: 'IDEMPOTENT-CHECKOUT-PRODUCT',
      price: 25,
      inventoryQty: 5,
    });
    await request.post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productId: product.id, quantity: 1 })
      .expect(201);

    const key = 'd7e34a90-3926-4cbe-9db8-0d58c04fc318';
    const makeRequest = () => request.post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Idempotency-Key', key)
      .send({ shippingAddressId: address.id });
    const responses = await Promise.all([makeRequest(), makeRequest()]);

    expect(responses.map(response => response.status)).toEqual([201, 201]);
    expect(responses[0].body.data.order.id).toBe(responses[1].body.data.order.id);
    await request.post('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('X-Idempotency-Key', key)
      .send({ shippingAddressId: address.id, notes: 'A different request' })
      .expect(409);
    const orders = await request.get('/api/v1/orders')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(orders.body.data.meta.total).toBe(1);
  });

  it('releases reserved inventory after payment failure and permits a safe retry', async () => {
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
    };
    const shippingAddress = await createTestAddress(userId);
    const product = await createTestProduct({ name: 'Payment Retry Product', sku: 'PAYMENT-RETRY-PRODUCT', price: 45, inventoryQty: 4 });
    const orderResponse = await auth.post('/api/v1/orders')
      .send({ shippingAddressId: shippingAddress.id, productId: product.id, quantity: 2 })
      .expect(201);
    const orderId = orderResponse.body.data.order.id as string;
    const paymentResponse = await auth.post('/api/v1/payments')
      .send({ orderId, provider: 'MOCK' })
      .expect(201);

    await auth.post('/api/v1/payments/mock/failure')
      .send({ orderId, paymentId: paymentResponse.body.data.payment.id })
      .expect(200);
    const failedOrder = await auth.get(`/api/v1/orders/${orderId}`).expect(200);
    expect(failedOrder.body.data.order.paymentStatus).toBe('FAILED');
    let productState = await auth.get(`/api/v1/products/${product.id}`).expect(200);
    expect(productState.body.data.product.inventory.availableQuantity).toBe(4);
    expect(productState.body.data.product.inventory.reservedQuantity).toBeUndefined();

    const retryPayment = await auth.post('/api/v1/payments')
      .send({ orderId, provider: 'MOCK' })
      .expect(201);
    await auth.post('/api/v1/payments/mock/success')
      .send({ orderId, paymentId: retryPayment.body.data.payment.id })
      .expect(200);
    const retriedOrder = await auth.get(`/api/v1/orders/${orderId}`).expect(200);
    expect(retriedOrder.body.data.order.paymentStatus).toBe('CAPTURED');
    productState = await auth.get(`/api/v1/products/${product.id}`).expect(200);
    expect(productState.body.data.product.inventory.availableQuantity).toBe(2);
    expect(productState.body.data.product.inventory.reservedQuantity).toBeUndefined();
  });

  it('prevents concurrent buyers from reserving more units than remain in stock', async () => {
    const firstAddress = await createTestAddress(userId);
    const secondUser = await createTestUser({ email: 'concurrent-checkout@example.com' });
    const secondAddress = await createTestAddress(secondUser.id);
    const { accessToken: secondToken } = await loginTestUser('concurrent-checkout@example.com', 'Test123!');
    const product = await createTestProduct({
      name: 'Single Unit Concurrency Product',
      sku: 'SINGLE-UNIT-CONCURRENCY',
      price: 35,
      inventoryQty: 1,
    });

    const responses = await Promise.all([
      request.post('/api/v1/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ shippingAddressId: firstAddress.id, productId: product.id, quantity: 1 }),
      request.post('/api/v1/orders')
        .set('Authorization', `Bearer ${secondToken}`)
        .send({ shippingAddressId: secondAddress.id, productId: product.id, quantity: 1 }),
    ]);

    expect(responses.map(response => response.status).sort()).toEqual([201, 409]);

    const productState = await request.get(`/api/v1/products/${product.id}`).expect(200);
    expect(productState.body.data.product.inventory.availableQuantity).toBe(0);
    expect(productState.body.data.product.inventory.reservedQuantity).toBeUndefined();

    const [firstOrders, secondOrders] = await Promise.all([
      request.get('/api/v1/orders').set('Authorization', `Bearer ${accessToken}`).expect(200),
      request.get('/api/v1/orders').set('Authorization', `Bearer ${secondToken}`).expect(200),
    ]);
    expect(firstOrders.body.data.data.length + secondOrders.body.data.data.length).toBe(1);
  });
});
