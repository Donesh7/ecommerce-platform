import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { app } from '../../src/index';
import { cleanupTestData, closeTestConnections, createTestProduct, createTestUser, loginTestUser } from '../utils/test-utils';

const request = supertest(app);

describe('Customer profile, wishlist, and review integration tests', () => {
  let accessToken: string;

  beforeEach(async () => {
    await cleanupTestData();
    await createTestUser({ email: 'customer-features@example.com' });
    ({ accessToken } = await loginTestUser('customer-features@example.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('updates a profile, manages a wishlist item, and creates a public product review', async () => {
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${accessToken}`),
      delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${accessToken}`),
    };
    const product = await createTestProduct({ name: 'Customer Features Product', sku: 'CUSTOMER-FEATURES-PRODUCT' });

    await auth.get('/api/v1/users/me/orders?limit=101').expect(400);
    await auth.get('/api/v1/users/me/reviews?page=0').expect(400);
    await auth.get('/api/v1/users/me/notifications?unreadOnly=maybe').expect(400);
    await auth.get('/api/v1/users/me/notifications?unreadOnly=false').expect(200);
    await auth.get('/api/v1/payments?status=NOT_A_PAYMENT_STATUS').expect(400);
    await request.get('/api/v1/products/featured/list?limit=51').expect(400);
    await request.get(`/api/v1/products/${product.id}/related?limit=21`).expect(400);

    const initialProfile = await auth.get('/api/v1/users/me').expect(200);
    expect(initialProfile.body.data.user.email).toBe('customer-features@example.com');
    const updatedProfile = await auth.patch('/api/v1/users/me')
      .send({ firstName: 'Updated', phone: '+15555550199' })
      .expect(200);
    expect(updatedProfile.body.data.user.firstName).toBe('Updated');
    expect(updatedProfile.body.data.user.phone).toBe('+15555550199');

    await auth.post('/api/v1/users/me/wishlist').send({ productId: product.id }).expect(201);
    const wishlist = await auth.get('/api/v1/users/me/wishlist').expect(200);
    expect(wishlist.body.data.wishlist.some((item: { productId: string }) => item.productId === product.id)).toBe(true);
    expect((await auth.get(`/api/v1/users/me/wishlist/check/${product.id}`).expect(200)).body.data.isWishlisted).toBe(true);
    await auth.delete(`/api/v1/users/me/wishlist/${product.id}`).expect(200);
    expect((await auth.get(`/api/v1/users/me/wishlist/check/${product.id}`).expect(200)).body.data.isWishlisted).toBe(false);

    await auth.post('/api/v1/reviews')
      .send({ productId: product.id, rating: 5, title: 'Great', comment: 'Works as expected.' })
      .expect(201);
    const publicReviews = await request.get(`/api/v1/reviews?productId=${product.id}`).expect(200);
    expect(publicReviews.body.data.data).toHaveLength(1);
    expect(publicReviews.body.data.data[0].rating).toBe(5);
    const ownReviews = await auth.get('/api/v1/users/me/reviews').expect(200);
    expect(ownReviews.body.data.data).toHaveLength(1);
  });
});
