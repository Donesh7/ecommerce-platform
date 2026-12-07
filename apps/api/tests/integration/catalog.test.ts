import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { app } from '../../src/index';
import { cleanupTestData, closeTestConnections, createTestCategory, createTestProduct } from '../utils/test-utils';
import { ProductStatus } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';

const request = supertest(app);

describe('Catalog API Integration Tests', () => {
  let categoryId: string;
  let productId: string;

  beforeEach(async () => {
    await cleanupTestData();
    const category = await createTestCategory({ name: 'API Test Category', slug: 'api-test-category' });
    categoryId = category.id;
    const product = await createTestProduct({
      name: 'API Test Product',
      sku: 'API-TEST-PRODUCT',
      categoryId,
      price: 42.5,
      inventoryQty: 7,
    });
    productId = product.id;
    await prisma.product.update({
      where: { id: productId },
      data: {
        cost: 8.5,
        isFeatured: true,
        inventory: { update: { reservedQuantity: 2, lowStockThreshold: 1 } },
      },
    });
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('lists products with pagination metadata', async () => {
    const response = await request.get('/api/v1/products?page=1&limit=10').expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
    expect(response.body.data.meta.total).toBe(1);
    expect(response.body.data.meta.limit).toBe(10);
  });

  it('publishes the versioned API route index', async () => {
    const response = await request.get('/api/v1').expect(200);

    expect(response.body.data.basePath).toBe('/api/v1');
    expect(response.body.data.routes.products).toBe('/products');
    expect(response.body.data.routes.payments).toBe('/payments');
  });

  it('preserves safe request IDs and replaces untrusted header values', async () => {
    const trustedId = await request.get('/api/v1').set('X-Request-ID', 'trace-id_2026.1').expect(200);
    expect(trustedId.headers['x-request-id']).toBe('trace-id_2026.1');

    const untrustedId = await request.get('/api/v1').set('X-Request-ID', 'bad$id<value>').expect(200);
    expect(untrustedId.headers['x-request-id']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });

  it('returns the request correlation ID for unknown API routes', async () => {
    const response = await request.get('/api/v1/no-such-endpoint')
      .set('X-Request-ID', 'unknown-route-check')
      .expect(404);

    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.meta.requestId).toBe('unknown-route-check');
    expect(response.headers['x-request-id']).toBe('unknown-route-check');
  });

  it('returns a product by slug and includes current inventory', async () => {
    const response = await request.get('/api/v1/products/slug/api-test-product').expect(200);

    expect(response.body.data.product.id).toBe(productId);
    expect(response.body.data.product.inventory).toEqual({ availableQuantity: 5, trackQuantity: true, allowBackorder: false });
  });

  it('omits internal cost and inventory details from public catalog endpoints', async () => {
    const relatedFixture = await createTestProduct({
      name: 'API Related Fixture', sku: 'API-RELATED-FIXTURE', categoryId, price: 22, inventoryQty: 4,
    });
    await prisma.product.update({
      where: { id: relatedFixture.id },
      data: {
        cost: 6,
        inventory: { update: { reservedQuantity: 1, lowStockThreshold: 2 } },
      },
    });

    const [list, byId, bySlug, search, featured, related, categoryProducts] = await Promise.all([
      request.get('/api/v1/products').expect(200),
      request.get(`/api/v1/products/${productId}`).expect(200),
      request.get('/api/v1/products/slug/api-test-product').expect(200),
      request.get('/api/v1/products/search/q?q=API%20Test').expect(200),
      request.get('/api/v1/products/featured/list').expect(200),
      request.get(`/api/v1/products/${productId}/related`).expect(200),
      request.get(`/api/v1/categories/${categoryId}/products`).expect(200),
    ]);

    const publicProducts = [
      list.body.data.data.find((product: { id: string }) => product.id === productId),
      byId.body.data.product,
      bySlug.body.data.product,
      search.body.data.data.find((product: { id: string }) => product.id === productId),
      featured.body.data.products.find((product: { id: string }) => product.id === productId),
      categoryProducts.body.data.data.find((product: { id: string }) => product.id === productId),
    ];
    expect(publicProducts.every(Boolean)).toBe(true);
    for (const product of publicProducts) {
      expect(product).not.toHaveProperty('cost');
      expect(product.inventory).toEqual({ availableQuantity: 5, trackQuantity: true, allowBackorder: false });
      expect(product.inventory).not.toHaveProperty('quantity');
      expect(product.inventory).not.toHaveProperty('reservedQuantity');
      expect(product.inventory).not.toHaveProperty('lowStockThreshold');
    }
    const relatedProduct = related.body.data.products.find((product: { id: string }) => product.id === relatedFixture.id);
    expect(relatedProduct).not.toHaveProperty('cost');
    expect(relatedProduct.inventory).toEqual({ availableQuantity: 3, trackQuantity: true, allowBackorder: false });
  });

  it('keeps drafts and inactive products hidden from public catalog endpoints', async () => {
    const draft = await createTestProduct({
      name: 'Private Draft Product', sku: 'PRIVATE-DRAFT-PRODUCT', categoryId, status: ProductStatus.DRAFT,
    });
    const inactive = await createTestProduct({
      name: 'Private Inactive Product', sku: 'PRIVATE-INACTIVE-PRODUCT', categoryId, status: ProductStatus.INACTIVE,
    });

    const normalList = await request.get('/api/v1/products').expect(200);
    const draftFilter = await request.get('/api/v1/products?status=DRAFT').expect(200);
    const search = await request.get('/api/v1/products/search/q?q=Private').expect(200);

    for (const response of [normalList, draftFilter, search]) {
      const ids = response.body.data.data.map((product: { id: string }) => product.id);
      expect(ids).not.toContain(draft.id);
      expect(ids).not.toContain(inactive.id);
    }
    await request.get(`/api/v1/products/${draft.id}`).expect(404);
    await request.get(`/api/v1/products/slug/${inactive.slug}`).expect(404);
  });

  it('keeps inactive categories hidden from public catalog endpoints', async () => {
    await prisma.category.update({ where: { id: categoryId }, data: { isActive: false } });

    const categories = await request.get('/api/v1/categories?isActive=false').expect(200);
    expect(categories.body.data.data.map((category: { id: string }) => category.id)).not.toContain(categoryId);
    await request.get(`/api/v1/categories/${categoryId}`).expect(404);
    await request.get('/api/v1/categories/slug/api-test-category').expect(404);
    await request.get(`/api/v1/categories/${categoryId}/products`).expect(404);
  });

  it('searches products through the documented q parameter', async () => {
    const response = await request.get('/api/v1/products/search/q?q=API%20Test').expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
  });

  it('uses indexed prefix search with tag and range filters and rejects unsupported sort fields', async () => {
    await prisma.product.update({ where: { id: productId }, data: { tags: ['catalog-search-test', 'alternate-search-tag'] } });

    const filtered = await request.get('/api/v1/products/search/q?q=API%20Tes&tags=catalog-search-test&minPrice=40&maxPrice=50').expect(200);
    expect(filtered.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
    const listedByTag = await request.get('/api/v1/products?tags=catalog-search-test').expect(200);
    expect(listedByTag.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
    const anyTag = await request.get('/api/v1/products/search/q?q=API%20Tes&tags=alternate-search-tag,missing-tag').expect(200);
    expect(anyTag.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);

    const outsidePriceRange = await request.get('/api/v1/products/search/q?q=API%20Tes&minPrice=45&maxPrice=50').expect(200);
    expect(outsidePriceRange.body.data.data.map((product: { id: string }) => product.id)).not.toContain(productId);

    const shortQueryFallback = await request.get('/api/v1/products/search/q?q=AP').expect(200);
    expect(shortQueryFallback.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);

    const inStock = await request.get('/api/v1/products/search/q?q=API%20Tes&inStock=true').expect(200);
    expect(inStock.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
    for (const sortBy of ['price', 'newest', 'rating', 'popularity']) {
      await request.get(`/api/v1/products/search/q?q=API%20Tes&sortBy=${sortBy}`).expect(200);
    }
    await request.get('/api/v1/products/search/q?q=API%20Tes&sortBy=relevance&sortOrder=asc').expect(200);

    await request.get('/api/v1/products?sortBy=passwordHash').expect(400);
    await request.get(`/api/v1/categories/${categoryId}/products?sortBy=passwordHash`).expect(400);
  });

  it('lists categories and products for a category', async () => {
    const categories = await request.get('/api/v1/categories').expect(200);
    expect(categories.body.data.data.map((category: { id: string }) => category.id)).toContain(categoryId);

    const products = await request.get(`/api/v1/categories/${categoryId}/products`).expect(200);
    expect(products.body.data.data.map((product: { id: string }) => product.id)).toContain(productId);
  });
});
