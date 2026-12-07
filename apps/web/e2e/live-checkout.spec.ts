import { expect, request, test, type APIResponse, type Page } from '@playwright/test';
import { csrfHeaders } from './helpers/auth';

const apiOrigin = 'http://127.0.0.1:3001';
const productSlug = 'everyday-smartphone';

test('live API: registration and login form create and authenticate an account', async ({ page }, testInfo) => {
  const email = `live-auth-e2e-${testInfo.workerIndex}-${Date.now()}@example.test`;
  const password = 'LiveE2e!2026';

  await page.goto('/register');
  await page.getByLabel('First Name').fill('Live');
  await page.getByLabel('Last Name').fill('Shopper');
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Phone Number').fill('+15555550126');
  await page.getByPlaceholder('Create a strong password').fill(password);
  await page.getByLabel('Confirm Password').fill(password);
  await page.getByRole('button', { name: 'Create Account' }).click();

  await expect(page).toHaveURL(new RegExp(`/login\\?email=${encodeURIComponent(email)}`));
  await expect(page.getByLabel('Email Address')).toHaveValue(email);
  await page.getByPlaceholder('Enter your password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:5174/');
  const accessCookie = (await page.context().cookies(apiOrigin)).find(cookie => cookie.name === 'access_token');
  expect(accessCookie?.httpOnly).toBe(true);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
  await expect(page.getByRole('heading', { name: 'Discover Quality Products' })).toBeVisible();
});

test('live API: authenticated login redirects stay on the storefront origin', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex, false);
  try {
    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.goto('/login?redirect=https%3A%2F%2Fattacker.example%2Faccount');
    await expect(page).toHaveURL('http://127.0.0.1:5174/');
  } finally {
    await session.api.dispose();
  }
});

async function expectStatus(response: APIResponse, expectedStatus: number) {
  if (response.status() !== expectedStatus) {
    throw new Error(`Expected HTTP ${expectedStatus}, received HTTP ${response.status()}: ${await response.text()}`);
  }
}

async function createCustomerWithAddress(workerIndex: number, saveAddress = true) {
  const api = await request.newContext({ baseURL: apiOrigin });
  const email = `live-e2e-${workerIndex}-${Date.now()}@example.test`;
  const password = 'LiveE2e!2026';
  const registrationHeaders = await csrfHeaders(api);
  const registration = await api.post('/api/v1/auth/register', {
    headers: registrationHeaders,
    data: { email, password, firstName: 'Live', lastName: 'E2E', phone: '+15555550123' },
  });
  await expectStatus(registration, 201);

  const login = await api.post('/api/v1/auth/login', {
    headers: await csrfHeaders(api),
    data: { email, password },
  });
  await expectStatus(login, 200);
  const { user } = (await login.json()).data;
  const accessCookie = login.headersArray().find(header =>
    header.name.toLowerCase() === 'set-cookie' && header.value.startsWith('access_token=')
  );
  const accessToken = accessCookie?.value.split(';', 1)[0].slice('access_token='.length);
  if (!accessToken) throw new Error('Login should issue an HTTP-only access cookie');
  const refreshCookie = login.headersArray().find(header =>
    header.name.toLowerCase() === 'set-cookie' && header.value.startsWith('refresh_token=')
  );
  const refreshToken = refreshCookie?.value.split(';', 1)[0].slice('refresh_token='.length);
  if (!refreshToken) throw new Error('Login should issue an HTTP-only refresh cookie');
  // Keep this API helper bearer-only so cookie-authenticated CSRF rules remain tested in the browser.
  await api.clearCookies();

  if (saveAddress) {
    const addressResponse = await api.post('/api/v1/addresses', {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: {
        type: 'SHIPPING',
        firstName: 'Live',
        lastName: 'E2E',
        street: '100 Test Avenue',
        city: 'San Francisco',
        state: 'California',
        postalCode: '94105',
        country: 'USA',
        phone: '+15555550123',
        isDefault: true,
      },
    });
    await expectStatus(addressResponse, 201);
  }

  const productResponse = await api.get(`/api/v1/products/slug/${productSlug}`);
  await expectStatus(productResponse, 200);
  const { product } = (await productResponse.json()).data;

  return { api, user, accessToken, refreshToken, product };
}

async function signInBrowser(page: Page, user: unknown, accessToken: string, refreshToken: string) {
  await page.context().addCookies([{
    name: 'access_token',
    value: accessToken,
    url: apiOrigin,
    httpOnly: true,
    sameSite: 'Lax',
  }, {
    name: 'refresh_token',
    value: refreshToken,
    url: apiOrigin,
    httpOnly: true,
    sameSite: 'Lax',
  }]);
  await page.addInitScript(({ storedUser }) => {
    localStorage.setItem('user', JSON.stringify(storedUser));
  }, { storedUser: user });
}

test('live API: Buy Now orders the product without creating a cart item', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex);
  try {
    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.goto(`/products/${session.product.id}`);
    await expect(page.getByRole('heading', { name: session.product.name })).toBeVisible();
    await page.getByRole('button', { name: 'Buy Now' }).click();
    await expect(page).toHaveURL(/\/checkout\?buyNow=/);
    await expect(page.getByRole('heading', { name: 'Shipping Address' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Razorpay payment interface selected.')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Review Order' })).toBeVisible();
    await page.getByRole('button', { name: 'Place Order' }).click();
    await expect(page.getByText('Payment successful')).toBeVisible();
    await expect(page.getByText(`Payment confirmed for ${session.product.name}.`)).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/ORD-/);

    const cart = await session.api.get('/api/v1/cart', { headers: { Authorization: `Bearer ${session.accessToken}` } });
    expect(cart.status()).toBe(200);
    expect((await cart.json()).data.cart.items).toHaveLength(0);
  } finally {
    await session.api.dispose();
  }
});

test('live API: cart checkout persists the order and empties the cart', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex);
  try {
    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.goto(`/products/${session.product.id}`);
    await expect(page.getByRole('heading', { name: session.product.name })).toBeVisible();
    await page.getByRole('button', { name: 'Add to Cart' }).click();
    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: 'Shopping Cart' })).toBeVisible();
    await expect(page.getByRole('main').getByText(session.product.name)).toBeVisible();
    await page.getByRole('link', { name: 'Proceed to Checkout' }).click();

    await expect(page.getByRole('heading', { name: 'Shipping Address' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Razorpay payment interface selected.')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Review Order' })).toBeVisible();
    await page.getByRole('button', { name: 'Place Order' }).click();
    await expect(page.getByText('Payment successful')).toBeVisible();
    await expect(page.getByText(`Payment confirmed for ${session.product.name}.`)).toBeVisible();

    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: 'Your cart is empty' })).toBeVisible();
    const orders = await session.api.get('/api/v1/orders', { headers: { Authorization: `Bearer ${session.accessToken}` } });
    expect(orders.status()).toBe(200);
    expect((await orders.json()).data.data).toHaveLength(1);
  } finally {
    await session.api.dispose();
  }
});

test('live API: address saved in checkout is reused after reloading', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex, false);
  try {
    const cartResponse = await session.api.post('/api/v1/cart/items', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      data: { productId: session.product.id, quantity: 1 },
    });
    await expectStatus(cartResponse, 201);

    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.goto('/checkout');
    await expect(page.getByText('No shipping address saved. Please add one to continue.')).toBeVisible();
    await page.getByRole('button', { name: 'Add Shipping Address' }).click();
    await page.getByLabel('First Name').fill('Saved');
    await page.getByLabel('Last Name').fill('Customer');
    await page.getByLabel('Street Address').fill('100 Saved Address Road');
    await page.getByLabel('Country').selectOption({ label: 'United States' });
    await page.getByLabel('State').selectOption({ label: 'California' });
    await page.getByLabel('City').selectOption({ label: 'San Francisco' });
    await page.getByLabel('Postal Code').fill('94105');
    await page.getByLabel('Phone').fill('+15555550124');
    await page.getByLabel('Set as default address').check();
    await page.getByRole('button', { name: 'Save Address' }).click();

    await expect(page.getByText('Saved Customer')).toBeVisible();
    const savedAddresses = await session.api.get('/api/v1/addresses', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    expect(savedAddresses.status()).toBe(200);
    expect((await savedAddresses.json()).data.addresses).toMatchObject([
      expect.objectContaining({ street: '100 Saved Address Road', isDefault: true }),
    ]);

    await page.reload();
    await expect(page.getByText('100 Saved Address Road')).toBeVisible();
    await expect(page.getByText('No shipping address saved. Please add one to continue.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Place Order' }).click();
    await expect(page.getByText(`Payment confirmed for ${session.product.name}.`)).toBeVisible();
  } finally {
    await session.api.dispose();
  }
});

test('live API: customer saves and removes a wishlist item and submits a product review', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex);
  try {
    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.goto(`/products/${session.product.id}`);
    await expect(page.getByRole('heading', { name: session.product.name })).toBeVisible();

    await page.getByRole('button', { name: 'Add to wishlist' }).click();
    await expect(page.getByRole('button', { name: 'Remove from wishlist' })).toBeVisible();
    await page.goto('/wishlist');
    await expect(page.getByText(session.product.name, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Remove ${session.product.name} from wishlist` }).click();
    await expect(page.getByRole('heading', { name: 'Your wishlist is empty' })).toBeVisible();

    await page.goto(`/products/${session.product.id}`);
    await page.getByRole('button', { name: 'Write a Review' }).click();
    await page.getByRole('button', { name: 'Rate 5 out of 5' }).click();
    await page.getByPlaceholder('Summarize your experience').fill('Excellent quality');
    await page.getByPlaceholder('Share your detailed experience...').fill('The product matches the description and arrived in great condition.');
    await page.getByRole('button', { name: 'Submit Review' }).click();
    await expect(page.getByText('Excellent quality')).toBeVisible();
    await expect(page.locator('#reviews').getByText('(1 reviews)')).toBeVisible();

    const reviews = await session.api.get(`/api/v1/reviews?productId=${session.product.id}`);
    expect(reviews.status()).toBe(200);
    expect((await reviews.json()).data.data).toMatchObject([
      expect.objectContaining({ title: 'Excellent quality', rating: 5 }),
    ]);
  } finally {
    await session.api.dispose();
  }
});

test('live API: browser refreshes an expired access cookie using the HTTP-only refresh cookie', async ({ page }, testInfo) => {
  const session = await createCustomerWithAddress(testInfo.workerIndex, false);
  try {
    await signInBrowser(page, session.user, session.accessToken, session.refreshToken);
    await page.context().addCookies([{
      name: 'access_token',
      value: 'expired-access-token',
      url: apiOrigin,
      httpOnly: true,
      sameSite: 'Lax',
    }]);

    await page.goto('/account');
    await expect(page.getByRole('heading', { name: `Hi, ${session.user.firstName}!` })).toBeVisible();

    const cookies = await page.context().cookies(apiOrigin);
    expect(cookies.find(cookie => cookie.name === 'access_token')?.value).not.toBe('expired-access-token');
    expect(cookies.find(cookie => cookie.name === 'access_token')?.httpOnly).toBe(true);
    expect(cookies.find(cookie => cookie.name === 'refresh_token')?.httpOnly).toBe(true);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
  } finally {
    await session.api.dispose();
  }
});
