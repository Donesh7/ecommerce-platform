import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { config } from '@ecommerce/config';
import { app } from '../../src/index';
import { cleanupTestData, closeTestConnections, createTestCategory, createTestSuperAdmin, createTestUser, loginTestUser } from '../utils/test-utils';

const request = supertest(app);

describe('Admin catalog CRUD integration tests', () => {
  let accessToken: string;

  beforeEach(async () => {
    await cleanupTestData();
    await createTestSuperAdmin();
    ({ accessToken } = await loginTestUser('superadmin@test.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('manages category hierarchy and product lifecycle through admin APIs', async () => {
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${accessToken}`),
      delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${accessToken}`),
    };

    const parentResponse = await auth.post('/api/v1/categories').send({
      name: 'Admin Catalog Parent', slug: 'admin-catalog-parent', sortOrder: 1,
    }).expect(201);
    const parentId = parentResponse.body.data.category.id as string;
    const childResponse = await auth.post('/api/v1/categories').send({
      name: 'Admin Catalog Child', slug: 'admin-catalog-child', parentId, sortOrder: 2,
    }).expect(201);
    const categoryId = childResponse.body.data.category.id as string;

    await auth.patch(`/api/v1/categories/${categoryId}`).send({ description: 'Updated category' }).expect(200);
    await auth.post('/api/v1/categories/reorder').send({ categories: [
      { id: parentId, sortOrder: 3 },
      { id: categoryId, sortOrder: 4, parentId },
    ] }).expect(200);
    const tree = await auth.get('/api/v1/categories/tree').expect(200);
    expect(tree.body.data.categories.find((category: { id: string }) => category.id === parentId)?.children[0].id).toBe(categoryId);
    expect((await auth.get(`/api/v1/categories/slug/admin-catalog-child`).expect(200)).body.data.category.id).toBe(categoryId);

    const created = await auth.post('/api/v1/products').send({
      sku: 'ADMIN-CATALOG-ONE',
      name: 'Admin Catalog One',
      slug: 'admin-catalog-one',
      description: 'Admin-managed product',
      price: 35,
      cost: 17,
      categoryId,
      status: 'ACTIVE',
      isFeatured: true,
      inventory: { quantity: 6, lowStockThreshold: 2 },
      images: [{ url: 'https://example.com/admin-catalog-one.png', altText: 'Catalog item', isPrimary: true }],
    }).expect(201);
    const productId = created.body.data.product.id as string;
    const managedProducts = await auth.get('/api/v1/products/admin/list?search=Admin%20Catalog%20One').expect(200);
    const managedProduct = managedProducts.body.data.data.find((product: { id: string }) => product.id === productId);
    expect(Number(managedProduct.cost)).toBe(17);
    expect(managedProduct.inventory.lowStockThreshold).toBe(2);
    const secondProduct = await auth.post('/api/v1/products').send({
      sku: 'ADMIN-CATALOG-TWO',
      name: 'Admin Catalog Two',
      slug: 'admin-catalog-two',
      price: 48,
      categoryId,
      status: 'ACTIVE',
      inventory: { quantity: 8, lowStockThreshold: 2 },
    }).expect(201);
    const secondProductId = secondProduct.body.data.product.id as string;

    await auth.patch(`/api/v1/products/${productId}`).send({ price: 40, isFeatured: true }).expect(200);
    const inventory = await auth.patch(`/api/v1/products/${productId}/inventory`)
      .send({ quantity: 1, lowStockThreshold: 2 })
      .expect(200);
    expect(inventory.body.data.inventory.quantity).toBe(1);
    expect(Number((await auth.get('/api/v1/products/slug/admin-catalog-one').expect(200)).body.data.product.price)).toBe(40);
    expect((await auth.get('/api/v1/products/featured/list?limit=10').expect(200)).body.data.products.some((product: { id: string }) => product.id === productId)).toBe(true);
    expect((await auth.get(`/api/v1/products/${productId}/related?limit=4`).expect(200)).body.data.products.some((product: { id: string }) => product.id === secondProductId)).toBe(true);
    expect((await auth.get(`/api/v1/categories/${categoryId}/products`).expect(200)).body.data.data).toHaveLength(2);

    const bulkUpdate = await auth.post('/api/v1/products/bulk-update').send({
      ids: [productId, secondProductId],
      updates: { isFeatured: false },
    }).expect(200);
    expect(bulkUpdate.body.data.updated).toBe(2);
    await auth.get('/api/v1/products/admin/low-stock').expect(200);
    await auth.delete(`/api/v1/products/${productId}`).expect(200);
    await auth.delete(`/api/v1/products/${secondProductId}`).expect(200);
    await auth.delete(`/api/v1/categories/${categoryId}`).expect(200);
    await auth.delete(`/api/v1/categories/${parentId}`).expect(200);
    await auth.get(`/api/v1/products/${productId}`).expect(404);
    await auth.get(`/api/v1/categories/${categoryId}`).expect(404);

    const categoryAudits = await auth.get('/api/v1/audit-logs?limit=100&entity=Category').expect(200);
    const categoryActions = categoryAudits.body.data.data.map((entry: { action: string }) => entry.action);
    expect(categoryActions).toEqual(expect.arrayContaining(['CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORIES_REORDERED', 'CATEGORY_DELETED']));

    const productAudits = await auth.get('/api/v1/audit-logs?limit=100&entity=Product').expect(200);
    const productActions = productAudits.body.data.data.map((entry: { action: string }) => entry.action);
    expect(productActions).toEqual(expect.arrayContaining(['PRODUCT_CREATED', 'PRODUCT_UPDATED', 'PRODUCT_INVENTORY_UPDATED', 'PRODUCTS_BULK_UPDATED', 'PRODUCT_DELETED']));
  });

  it('allows an administrator to inspect products that are not published', async () => {
    const auth = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${accessToken}`),
      post: (path: string) => request.post(path).set('Authorization', `Bearer ${accessToken}`),
    };
    const category = await createTestCategory({ name: 'Draft Admin Category', slug: 'draft-admin-category' });
    const draft = await auth.post('/api/v1/products').send({
      sku: 'ADMIN-DRAFT-PRODUCT',
      name: 'Admin Draft Product',
      slug: 'admin-draft-product',
      price: 25,
      categoryId: category.id,
      status: 'DRAFT',
      inventory: { quantity: 0 },
    }).expect(201);

    const publicList = await auth.get('/api/v1/products?status=DRAFT').expect(200);
    expect(publicList.body.data.data.map((product: { id: string }) => product.id)).not.toContain(draft.body.data.product.id);
    const listed = await auth.get('/api/v1/products/admin/list?status=DRAFT').expect(200);
    expect(listed.body.data.data.map((product: { id: string }) => product.id)).toContain(draft.body.data.product.id);
    expect((await auth.get(`/api/v1/products/${draft.body.data.product.id}`).expect(404)).body.success).toBe(false);
    expect((await auth.get(`/api/v1/products/admin/${draft.body.data.product.id}`).expect(200)).body.data.product.status).toBe('DRAFT');
  });

  it('lets a super-admin upload and retrieve a signature-checked image', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const uploaded = await request.post('/api/v1/images/upload')
      .set('Authorization', `Bearer ${accessToken}`)
      .attach('image', png, { filename: 'product.png', contentType: 'image/png' })
      .expect(201);
    const imageUrl = new URL(uploaded.body.data.image.url);
    const filePath = resolve(config.upload.uploadDir, imageUrl.pathname.split('/').at(-1)!);

    try {
      expect(uploaded.body.data.image.mimeType).toBe('image/png');
      const served = await request.get(imageUrl.pathname).expect(200);
      expect(served.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(Buffer.from(served.body)).toEqual(png);

      const imageAudits = await request.get('/api/v1/audit-logs?entity=Image')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(imageAudits.body.data.data.map((entry: { action: string }) => entry.action)).toContain('IMAGE_UPLOADED');
    } finally {
      await unlink(filePath).catch(() => undefined);
    }
  });

  it('rejects image uploads without catalog permissions and rejects spoofed image bytes', async () => {
    const customer = await createTestUser({ email: 'image-upload-customer@example.com' });
    const { accessToken: customerToken } = await loginTestUser(customer.email, customer.password);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const denied = await request.post('/api/v1/images/upload')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('image', png, { filename: 'product.png', contentType: 'image/png' })
      .expect(403);
    expect(denied.body.error.code).toBe('AUTHORIZATION_ERROR');

    const spoofed = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    const rejected = await request.post('/api/v1/images/upload')
      .set('Authorization', `Bearer ${accessToken}`)
      .attach('image', spoofed, { filename: 'fake.png', contentType: 'image/png' })
      .expect(400);
    expect(rejected.body.error.message).toContain('not a supported image');
  });
});
