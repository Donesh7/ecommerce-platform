import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { app } from '../../src/index';
import {
  cleanupTestData,
  closeTestConnections,
  createTestAddress,
  createTestProduct,
  createTestSuperAdmin,
  createTestUser,
  loginTestUser,
} from '../utils/test-utils';

const request = supertest(app);

describe('Coupon and cart API integration tests', () => {
  let customerId: string;
  let customerToken: string;
  let adminToken: string;

  beforeEach(async () => {
    await cleanupTestData();
    const customer = await createTestUser({ email: 'coupon-customer@example.com' });
    customerId = customer.id;
    await createTestSuperAdmin();
    ({ accessToken: customerToken } = await loginTestUser('coupon-customer@example.com', 'Test123!'));
    ({ accessToken: adminToken } = await loginTestUser('superadmin@test.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('creates, validates, applies, updates, lists, and removes a coupon through its API flow', async () => {
    const customer = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${customerToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${customerToken}`),
    };
    const admin = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${adminToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${adminToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${adminToken}`),
      delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${adminToken}`),
    };
    const product = await createTestProduct({ name: 'Coupon Cart Product', sku: 'COUPON-CART-PRODUCT', price: 100 });
    const address = await createTestAddress(customerId);
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();

    const couponResponse = await admin.post('/api/v1/coupons/admin').send({
      code: 'SAVE10',
      type: 'PERCENTAGE',
      value: 10,
      minOrderAmount: 50,
      startsAt,
      expiresAt,
      isActive: true,
    }).expect(201);
    const couponId = couponResponse.body.data.coupon.id as string;

    await customer.post('/api/v1/cart/items').send({ productId: product.id, quantity: 1 }).expect(201);
    const applied = await customer.post('/api/v1/cart/coupon').send({ code: 'save10' }).expect(200);
    expect(applied.body.data.discountAmount).toBe(10);
    expect((await customer.get('/api/v1/cart/summary').expect(200)).body.data.subtotal).toBe(100);

    const order = await customer.post('/api/v1/orders')
      .send({ shippingAddressId: address.id, couponCode: 'SAVE10' })
      .expect(201);
    expect(Number(order.body.data.order.discountAmount)).toBe(10);
    expect(Number(order.body.data.order.total)).toBe(98);

    const listed = await admin.get('/api/v1/coupons/admin?search=save10').expect(200);
    expect(listed.body.data.data.some((coupon: { id: string }) => coupon.id === couponId)).toBe(true);
    const updated = await admin.patch(`/api/v1/coupons/admin/${couponId}`).send({ description: 'Ten percent off' }).expect(200);
    expect(updated.body.data.coupon.description).toBe('Ten percent off');
    await admin.delete(`/api/v1/coupons/admin/${couponId}`).expect(200);
    expect((await admin.get('/api/v1/coupons/admin').expect(200)).body.data.data.some((coupon: { id: string }) => coupon.id === couponId)).toBe(false);

    const couponAudits = await admin.get('/api/v1/audit-logs?limit=100&entity=Coupon').expect(200);
    const couponActions = couponAudits.body.data.data.map((entry: { action: string }) => entry.action);
    expect(couponActions).toEqual(expect.arrayContaining(['COUPON_CREATED', 'COUPON_UPDATED', 'COUPON_DELETED']));
  });

  it('does not allow concurrent orders to exceed a coupon usage limit', async () => {
    const product = await createTestProduct({ name: 'Limited Coupon Product', sku: 'LIMITED-COUPON-PRODUCT', price: 100 });
    const firstAddress = await createTestAddress(customerId);
    const secondCustomer = await createTestUser({ email: 'coupon-second-customer@example.com' });
    const { accessToken: secondToken } = await loginTestUser('coupon-second-customer@example.com', 'Test123!');
    const secondAddress = await createTestAddress(secondCustomer.id);
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();

    await request.post('/api/v1/coupons/admin')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'ONETIME',
        type: 'PERCENTAGE',
        value: 10,
        startsAt,
        expiresAt,
        usageLimit: 1,
        isActive: true,
      })
      .expect(201);

    await request.post('/api/v1/cart/items').set('Authorization', `Bearer ${customerToken}`)
      .send({ productId: product.id, quantity: 1 }).expect(201);
    await request.post('/api/v1/cart/items').set('Authorization', `Bearer ${secondToken}`)
      .send({ productId: product.id, quantity: 1 }).expect(201);

    const attempts = await Promise.all([
      request.post('/api/v1/orders').set('Authorization', `Bearer ${customerToken}`)
        .send({ shippingAddressId: firstAddress.id, couponCode: 'ONETIME' }),
      request.post('/api/v1/orders').set('Authorization', `Bearer ${secondToken}`)
        .send({ shippingAddressId: secondAddress.id, couponCode: 'ONETIME' }),
    ]);

    expect(attempts.map(response => response.status).sort()).toEqual([201, 409]);
  });
});
