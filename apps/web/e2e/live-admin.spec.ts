import { expect, request, test, type APIResponse } from '@playwright/test';
import { csrfHeaders } from './helpers/auth';

const apiOrigin = 'http://127.0.0.1:3001';

async function expectApiStatus(response: APIResponse, status: number) {
  expect(response.status(), await response.text()).toBe(status);
}

async function loginForBearer(email: string, password: string) {
  const api = await request.newContext({ baseURL: apiOrigin });
  const login = await api.post('/api/v1/auth/login', {
    headers: await csrfHeaders(api),
    data: { email, password },
  });
  await expectApiStatus(login, 200);
  const accessCookie = login.headersArray().find(header =>
    header.name.toLowerCase() === 'set-cookie' && header.value.startsWith('access_token=')
  );
  const accessToken = accessCookie?.value.split(';', 1)[0].slice('access_token='.length);
  if (!accessToken) throw new Error('Login should issue an HTTP-only access cookie');
  await api.clearCookies();
  return { api, accessToken };
}

test('live API: super admin creates catalog records and updates customer access', async ({ page }, testInfo) => {
  const unique = `${testInfo.workerIndex}-${Date.now()}`;
  const categoryName = `Live Admin ${unique}`;
  const productName = `Live Product ${unique}`;
  const customerEmail = `live-admin-customer-${unique}@example.test`;

  await page.goto('/login?redirect=%2Fadmin');
  await page.getByLabel('Email Address').fill('admin-e2e@example.test');
  await page.getByPlaceholder('Enter your password').fill('E2eAdmin!2026');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible();

  await page.goto('/admin/categories');
  await page.getByRole('button', { name: 'Add Category' }).first().click();
  await page.getByLabel('Name *').fill(categoryName);
  await page.getByRole('button', { name: 'Create category' }).click();
  await expect(page.getByText(categoryName, { exact: true })).toBeVisible();

  await page.goto('/admin/products');
  await page.getByRole('button', { name: 'Add Product' }).click();
  await page.getByLabel('SKU *').fill(`LIVE-ADMIN-${unique}`);
  await page.getByLabel('Name *').fill(productName);
  await page.getByLabel('Slug *').fill(`live-product-${unique}`);
  await page.getByLabel('Category *').selectOption({ label: categoryName });
  await page.getByLabel('Price *').fill('39.99');
  await page.getByRole('button', { name: 'Create product' }).click();
  await expect(page.getByText(productName, { exact: true })).toBeVisible();

  const couponCode = `LIVE${unique}`.toUpperCase();
  await page.goto('/admin/coupons');
  await page.getByLabel('Code').fill(couponCode);
  await page.getByLabel('Discount percent').fill('15');
  await page.getByRole('button', { name: 'Create coupon' }).click();
  await expect(page.getByText(couponCode, { exact: true })).toBeVisible();

  await page.goto('/admin/analytics');
  await expect(page.getByRole('heading', { name: 'Store analytics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Daily captured sales' })).toBeVisible();
  await expect(page.getByText('Active products', { exact: true })).toBeVisible();

  await page.goto('/admin/audit-logs');
  await expect(page.getByRole('heading', { name: 'Audit history' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'PRODUCT_CREATED' })).toBeVisible();

  const customerApi = await request.newContext({ baseURL: apiOrigin });
  try {
    const registration = await customerApi.post('/api/v1/auth/register', {
      headers: await csrfHeaders(customerApi),
      data: {
        email: customerEmail,
        password: 'LiveAdmin!2026',
        firstName: 'Live',
        lastName: 'Admin Customer',
        phone: '+15555550177',
      },
    });
    expect(registration.status(), await registration.text()).toBe(201);
  } finally {
    await customerApi.dispose();
  }

  await page.goto('/admin/customers');
  const customerRow = page.getByRole('row').filter({ hasText: customerEmail });
  await expect(customerRow).toBeVisible();
  const customerRole = customerRow.getByRole('combobox').nth(0);
  await customerRole.selectOption('ADMIN');
  await expect(customerRole).toHaveValue('ADMIN');

  const couponPermission = page.getByRole('checkbox', { name: /coupon:read/ });
  await couponPermission.check();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByText('Permissions saved')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: customerEmail }).getByRole('combobox').nth(0)).toHaveValue('ADMIN');
  await expect(page.getByRole('checkbox', { name: /coupon:read/ })).toBeChecked();
});

test('live API: admin approves a real local refund request from a customer order', async ({ page }, testInfo) => {
  const email = `live-refund-${testInfo.workerIndex}-${Date.now()}@example.test`;
  const password = 'LiveRefund!2026';
  const customer = await request.newContext({ baseURL: apiOrigin });
  const admin = await loginForBearer('admin-e2e@example.test', 'E2eAdmin!2026');

  try {
    const registration = await customer.post('/api/v1/auth/register', {
      headers: await csrfHeaders(customer),
      data: { email, password, firstName: 'Refund', lastName: 'Customer', phone: '+15555550178' },
    });
    await expectApiStatus(registration, 201);
    const customerAuth = await loginForBearer(email, password);
    try {
      const authorization = { Authorization: `Bearer ${customerAuth.accessToken}` };
      const productResponse = await customer.get('/api/v1/products/slug/everyday-smartphone');
      await expectApiStatus(productResponse, 200);
      const product = (await productResponse.json()).data.product;
      const addressResponse = await customer.post('/api/v1/addresses', {
        headers: authorization,
        data: {
          type: 'SHIPPING', firstName: 'Refund', lastName: 'Customer', street: '100 Refund Avenue',
          city: 'San Francisco', state: 'California', postalCode: '94105', country: 'USA',
          phone: '+15555550178', isDefault: true,
        },
      });
      await expectApiStatus(addressResponse, 201);
      const address = (await addressResponse.json()).data.address;

      const orderResponse = await customer.post('/api/v1/orders', {
        headers: authorization,
        data: { shippingAddressId: address.id, productId: product.id, quantity: 1 },
      });
      await expectApiStatus(orderResponse, 201);
      const order = (await orderResponse.json()).data.order;
      const paymentResponse = await customer.post('/api/v1/payments', {
        headers: authorization,
        data: { orderId: order.id, provider: 'MOCK' },
      });
      await expectApiStatus(paymentResponse, 201);
      const paymentId = (await paymentResponse.json()).data.payment.id;
      await expectApiStatus(await customer.post('/api/v1/payments/mock/success', {
        headers: authorization, data: { orderId: order.id, paymentId },
      }), 200);

      const adminAuthorization = { Authorization: `Bearer ${admin.accessToken}` };
      for (const status of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
        await expectApiStatus(await admin.api.patch(`/api/v1/orders/admin/${order.id}/status`, {
          headers: adminAuthorization, data: { status },
        }), 200);
      }
      await expectApiStatus(await customer.post(`/api/v1/orders/${order.id}/refund`, { headers: authorization }), 201);

      await page.goto('/login?redirect=%2Fadmin');
      await page.getByLabel('Email Address').fill('admin-e2e@example.test');
      await page.getByPlaceholder('Enter your password').fill('E2eAdmin!2026');
      await page.getByRole('button', { name: 'Sign In' }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await page.goto('/admin/orders');
      const refundTable = page.getByRole('heading', { name: 'Refund requests' }).locator('..').getByRole('table');
      const refundRow = refundTable.getByRole('row').filter({ hasText: email });
      await expect(refundRow).toBeVisible();
      await refundRow.getByRole('button', { name: 'Approve' }).click();
      await expect(refundRow.getByRole('cell', { name: 'COMPLETED' })).toBeVisible();
    } finally {
      await customerAuth.api.dispose();
    }
  } finally {
    await customer.dispose();
    await admin.api.dispose();
  }
});
