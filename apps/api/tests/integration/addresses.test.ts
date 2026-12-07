import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { app } from '../../src/index';
import {
  cleanupTestData,
  closeTestConnections,
  createTestAddress,
  createTestUser,
  loginTestUser,
} from '../utils/test-utils';

const request = supertest(app);

describe('Address API Integration Tests', () => {
  let accessToken: string;
  const authenticated = {
    get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
    post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
    patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${accessToken}`),
    delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${accessToken}`),
  };

  beforeEach(async () => {
    await cleanupTestData();
    await createTestUser({ email: 'address-owner@example.com' });
    ({ accessToken } = await loginTestUser('address-owner@example.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('creates, lists, updates, defaults, and deletes a shipping address', async () => {
    const createResponse = await authenticated
      .post('/api/v1/addresses')
      .send({
        type: 'SHIPPING',
        firstName: 'Test',
        lastName: 'Customer',
        street: '100 Main Street',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        country: 'India',
        phone: '+919876543210',
        isDefault: true,
      })
      .expect(201);

    const addressId = createResponse.body.data.address.id as string;
    expect(addressId).toBeDefined();

    const listResponse = await authenticated.get('/api/v1/addresses').expect(200);
    expect(listResponse.body.data.addresses.map((address: { id: string }) => address.id)).toContain(addressId);

    const updateResponse = await authenticated
      .patch(`/api/v1/addresses/${addressId}`)
      .send({ street: '200 Main Street' })
      .expect(200);
    expect(updateResponse.body.data.address.street).toBe('200 Main Street');

    const defaultResponse = await authenticated
      .post(`/api/v1/addresses/${addressId}/default`)
      .expect(200);
    expect(defaultResponse.body.data.address.isDefault).toBe(true);

    await authenticated.delete(`/api/v1/addresses/${addressId}`).expect(200);
    const afterDelete = await authenticated.get('/api/v1/addresses').expect(200);
    expect(afterDelete.body.data.addresses).toHaveLength(0);
  });

  it('does not return another customer\'s address', async () => {
    const { id: otherUserId } = await createTestUser({ email: 'address-other@example.com' });
    const address = await createTestAddress(otherUserId);

    await authenticated.get(`/api/v1/addresses/${address.id}`).expect(404);
  });
});
