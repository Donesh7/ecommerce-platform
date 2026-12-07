import { describe, expect, it } from 'vitest';
import {
  createCategorySchema,
  createPaymentSchema,
  createProductSchema,
  createReviewSchema,
  updateProfileSchema,
} from '@ecommerce/validation';

const productId = 'c2184880-2b0e-47bd-9a04-964687341672';

describe('URL validation security', () => {
  it.each(['javascript:alert(1)', 'data:image/svg+xml,<svg onload=alert(1)>'])('rejects unsafe profile avatar schemes: %s', (avatar) => {
    expect(updateProfileSchema.safeParse({ avatar }).success).toBe(false);
  });

  it('accepts HTTP(S) image URLs in profile and catalog fields', () => {
    expect(updateProfileSchema.safeParse({ avatar: 'https://images.example.com/avatar.png' }).success).toBe(true);
    expect(createCategorySchema.safeParse({
      name: 'Beauty',
      slug: 'beauty',
      image: 'http://localhost:5173/category.png',
    }).success).toBe(true);
    expect(createProductSchema.safeParse({
      sku: 'SAFE-1',
      name: 'Safe image product',
      slug: 'safe-image-product',
      price: 9.99,
      categoryId: productId,
      images: [{ url: 'https://images.example.com/product.png' }],
    }).success).toBe(true);
  });

  it('rejects executable schemes for product, category, and review images', () => {
    expect(createCategorySchema.safeParse({ name: 'Beauty', slug: 'beauty', image: 'javascript:alert(1)' }).success).toBe(false);
    expect(createProductSchema.safeParse({
      sku: 'SAFE-2',
      name: 'Unsafe image product',
      slug: 'unsafe-image-product',
      price: 9.99,
      categoryId: productId,
      images: [{ url: 'javascript:alert(1)' }],
    }).success).toBe(false);
    expect(createReviewSchema.safeParse({
      productId,
      rating: 5,
      images: ['data:image/svg+xml,<svg onload=alert(1)>'],
    }).success).toBe(false);
  });

  it('rejects client-supplied payment amounts, currencies, and return URLs in the local payment API', () => {
    expect(createPaymentSchema.safeParse({
      orderId: productId,
      provider: 'MOCK',
      amount: 9.99,
      currency: 'USD',
      returnUrl: 'https://attacker.example/redirect',
    }).success).toBe(false);
    expect(createPaymentSchema.safeParse({ orderId: productId, provider: 'MOCK' }).success).toBe(true);
  });
});
