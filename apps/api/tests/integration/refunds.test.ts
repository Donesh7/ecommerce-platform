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

describe('Refund workflow integration tests', () => {
  let customerToken: string;
  let otherCustomerToken: string;
  let adminToken: string;
  let customerId: string;

  beforeEach(async () => {
    await cleanupTestData();
    const customer = await createTestUser({ email: 'refund-customer@example.com' });
    customerId = customer.id;
    await createTestUser({ email: 'other-refund-customer@example.com' });
    await createTestSuperAdmin();

    ({ accessToken: customerToken } = await loginTestUser('refund-customer@example.com', 'Test123!'));
    ({ accessToken: otherCustomerToken } = await loginTestUser('other-refund-customer@example.com', 'Test123!'));
    ({ accessToken: adminToken } = await loginTestUser('superadmin@test.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('enforces ownership and processes a local refund with notification and audit history', async () => {
    const customer = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${customerToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${customerToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${customerToken}`),
    };
    const otherCustomer = {
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${otherCustomerToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${otherCustomerToken}`),
    };
    const admin = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${adminToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${adminToken}`),
    };

    const address = await createTestAddress(customerId);
    const product = await createTestProduct({ name: 'Refundable Product', sku: 'REFUNDABLE-PRODUCT', price: 75 });
    const orderResponse = await customer.post('/api/v1/orders')
      .send({ shippingAddressId: address.id, productId: product.id, quantity: 1 })
      .expect(201);
    const orderId = orderResponse.body.data.order.id as string;

    const paymentResponse = await customer.post('/api/v1/payments')
      .send({ orderId, provider: 'MOCK' })
      .expect(201);
    await customer.post('/api/v1/payments/mock/success')
      .send({ orderId, paymentId: paymentResponse.body.data.payment.id })
      .expect(200);

    await admin.patch(`/api/v1/orders/admin/${orderId}/status`).send({ status: 'PROCESSING' }).expect(200);
    await admin.patch(`/api/v1/orders/admin/${orderId}/status`).send({ status: 'SHIPPED' }).expect(200);
    await admin.patch(`/api/v1/orders/admin/${orderId}/status`).send({ status: 'DELIVERED' }).expect(200);

    await otherCustomer.post(`/api/v1/orders/${orderId}/refund`).expect(404);
    const refundResponse = await customer.post(`/api/v1/orders/${orderId}/refund`).expect(201);
    const refundId = refundResponse.body.data.refund.id as string;
    expect(refundResponse.body.data.refund.status).toBe('PENDING');

    const refundQueue = await admin.get('/api/v1/orders/admin/refunds?page=1&limit=10').expect(200);
    expect(refundQueue.body.data.data.some((refund: { id: string }) => refund.id === refundId)).toBe(true);

    const reviewResponse = await admin.patch(`/api/v1/orders/admin/refunds/${refundId}`)
      .send({ action: 'APPROVE' })
      .expect(200);
    expect(reviewResponse.body.data.refund.status).toBe('COMPLETED');

    const order = await customer.get(`/api/v1/orders/${orderId}`).expect(200);
    expect(order.body.data.order.status).toBe('REFUNDED');
    expect(order.body.data.order.paymentStatus).toBe('REFUNDED');

    const notifications = await customer.get('/api/v1/users/me/notifications?limit=20').expect(200);
    const refundNotification = notifications.body.data.data.find((item: { type: string }) => item.type === 'REFUND_PROCESSED');
    expect(refundNotification).toBeDefined();
    expect(refundNotification.isRead).toBe(false);
    await otherCustomer.patch(`/api/v1/users/me/notifications/${refundNotification.id}/read`).expect(404);
    await customer.patch(`/api/v1/users/me/notifications/${refundNotification.id}/read`).expect(200);
    const afterMarkRead = await customer.get('/api/v1/users/me/notifications?unreadOnly=true&limit=20').expect(200);
    expect(afterMarkRead.body.data.data.some((item: { id: string }) => item.id === refundNotification.id)).toBe(false);

    const allUnread = await customer.get('/api/v1/users/me/notifications?unreadOnly=true&limit=20').expect(200);
    if (allUnread.body.data.data.length) {
      await customer.patch('/api/v1/users/me/notifications/read-all').expect(200);
      const afterMarkAll = await customer.get('/api/v1/users/me/notifications?unreadOnly=true&limit=20').expect(200);
      expect(afterMarkAll.body.data.data).toHaveLength(0);
    }

    const auditLogs = await admin.get('/api/v1/audit-logs?limit=100&entity=Refund').expect(200);
    const refundActions = auditLogs.body.data.data.map((entry: { action: string }) => entry.action);
    expect(refundActions).toContain('REFUND_REQUESTED');
    expect(refundActions).toContain('REFUND_APPROVED');
  });
});
