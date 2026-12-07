import { expect, test } from '@playwright/test';

const productId = 'b956a440-05c5-43ce-8479-0123456789ab';
const orderId = '1932fe8d-a26b-4cc7-a634-b3bfcc7b4102';
const addressId = '2d5115a3-9042-45c4-b7aa-0123456789ab';
const user = {
  id: '3cb99189-9056-4137-8c04-0123456789ab',
  email: 'e2e-customer@example.com',
  firstName: 'Test',
  lastName: 'Customer',
  phone: '+15555550123',
  role: 'CUSTOMER',
  status: 'ACTIVE',
};

test('buy now completes checkout without adding the product to the cart', async ({ page }) => {
  let createdOrder: Record<string, unknown> | undefined;
  await page.addInitScript(({ storedUser }) => {
    localStorage.setItem('user', JSON.stringify(storedUser));
  }, { storedUser: user });

  await page.route('**/api/v1/**', async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const success = (data: unknown) => ({ success: true, data });
    const cart = { id: 'cart-e2e', items: [], subtotal: 0, itemCount: 0 };

    if (pathname.endsWith('/auth/me')) return json(success({ user }));
    if (pathname.endsWith('/auth/csrf-token')) return json(success({ csrfToken: 'e2e-csrf-token' }));
    if (pathname.endsWith('/cart/merge') && method === 'POST') return json(success({ cart }));
    if (pathname.endsWith('/cart') && method === 'GET') return json(success({ cart }));
    if (pathname.endsWith('/addresses')) return json(success({ addresses: [{
      id: addressId,
      type: 'SHIPPING',
      firstName: 'Test',
      lastName: 'Customer',
      street: '12 Market Street',
      street2: '',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
      phone: '+15555550123',
      isDefault: true,
    }] }));
    if (pathname.endsWith(`/products/${productId}`)) return json(success({ product: {
      id: productId,
      name: 'E2E Test Product',
      slug: 'e2e-test-product',
      sku: 'E2E-TEST-PRODUCT',
      description: 'A locally simulated checkout test item.',
      price: 75,
      compareAtPrice: null,
      status: 'ACTIVE',
      isFeatured: false,
      images: [],
      category: { id: 'category-e2e', name: 'Test Category' },
      inventory: { quantity: 10, reservedQuantity: 0, allowBackorder: false },
      averageRating: 5,
      reviewCount: 0,
    } }));
    if (pathname.endsWith(`/wishlist/check/${productId}`)) return json(success({ isWishlisted: false }));
    if (pathname.endsWith('/reviews')) return json(success({ data: [], meta: { total: 0, page: 1, limit: 10, averageRating: 0 } }));
    if (pathname.endsWith(`/products/${productId}/related`)) return json(success({ products: [] }));
    if (pathname.endsWith('/orders') && method === 'POST') {
      createdOrder = route.request().postDataJSON();
      return json(success({ order: { id: orderId, orderNumber: 'ORD-E2E-1', total: 90.99, currency: 'USD' } }), 201);
    }
    if (pathname.endsWith('/payments') && method === 'POST') {
      return json(success({ payment: { id: 'payment-e2e', provider: 'MOCK' } }), 201);
    }
    if (pathname.endsWith('/payments/mock/success') && method === 'POST') return json(success({ status: 'CAPTURED' }));
    if (pathname.endsWith('/products') && searchParams.has('page')) return json(success({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } }));
    if (pathname.endsWith('/categories')) return json(success({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 0 } }));
    return json(success({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } }));
  });

  await page.goto(`/products/${productId}`);
  await expect(page.getByRole('heading', { name: 'E2E Test Product' })).toBeVisible();
  await page.getByRole('button', { name: 'Buy Now' }).click();
  await expect(page).toHaveURL(/\/checkout\?buyNow=/);
  await expect(page.getByRole('heading', { name: 'Shipping Address' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Razorpay payment interface selected.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Review Order' })).toBeVisible();
  await page.getByRole('button', { name: 'Place Order' }).click();
  await expect(page.getByText('Payment successful')).toBeVisible();
  await expect(page.getByText('Payment confirmed for E2E Test Product.')).toBeVisible();
  await expect(page.getByText(/ORD-E2E-1/)).toHaveCount(0);
  expect(createdOrder).toMatchObject({ shippingAddressId: addressId, productId, quantity: 1 });
});

test('redirects guests to login when opening checkout', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({
    status: 401,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { code: 'AUTHENTICATION_ERROR', message: 'Access token required' } }),
  }));
  await page.route('**/api/v1/cart', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: { cart: { items: [], subtotal: 0, itemCount: 0 } } }),
  }));

  await page.goto('/checkout');
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});
