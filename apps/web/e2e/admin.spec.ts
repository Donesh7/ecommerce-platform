import { expect, test } from '@playwright/test';

const admin = {
  id: 'e2e-admin-user',
  email: 'admin-e2e@example.test',
  firstName: 'E2E',
  lastName: 'Admin',
  role: 'ADMIN',
  status: 'ACTIVE',
};

test('admin can open the dashboard and view overview metrics', async ({ page }) => {
  const corsHeaders = {
    'Access-Control-Allow-Origin': 'http://127.0.0.1:5174',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
  };

  await page.addInitScript(({ user }) => {
    localStorage.setItem('user', JSON.stringify(user));
  }, { user: admin });

  await page.route('**/api/v1/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    if (method === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders });
    }
    if (pathname.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, data: { user: admin } }),
      });
    }
    if (pathname.endsWith('/analytics/overview')) {
      return route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, data: { summary: {
          revenue: 1250,
          totalOrders: 12,
          customers: 8,
          activeProducts: 24,
          pendingOrders: 2,
        }, recentOrders: [] } }),
      });
    }
    return route.fulfill({
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: true, data: { cart: { items: [], subtotal: 0, itemCount: 0 }, data: [] } }),
    });
  });

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Admin Dashboard' })).toBeVisible();
  await expect(page.getByText('$1250.00')).toBeVisible();
  await expect(page.getByText('12', { exact: true })).toBeVisible();
  await expect(page.getByText('No orders yet.')).toBeVisible();
});

test('admin can create a category and see it in the category list', async ({ page }) => {
  const categories: Array<Record<string, unknown>> = [];
  await page.addInitScript(({ user }) => {
    localStorage.setItem('user', JSON.stringify(user));
  }, { user: admin });

  await page.route('**/api/v1/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    const corsHeaders = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:5174',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-CSRF-Token, x-session-id',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
    if (pathname.endsWith('/auth/me')) {
      return route.fulfill({ status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ success: true, data: { user: admin } }) });
    }
    if (pathname.endsWith('/auth/csrf-token')) {
      return route.fulfill({ status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ success: true, data: { csrfToken: 'e2e-csrf-token' } }) });
    }
    if (pathname.endsWith('/categories') && method === 'POST') {
      const created = { id: 'category-e2e-1', ...route.request().postDataJSON(), parentId: null, parent: null, _count: { products: 0, children: 0 } };
      categories.push(created);
      return route.fulfill({ status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ success: true, data: { category: created } }) });
    }
    if (pathname.endsWith('/categories') && method === 'GET') {
      return route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ success: true, data: { data: categories, meta: { total: categories.length, page: 1, limit: 50, totalPages: categories.length ? 1 : 0, hasNext: false, hasPrev: false } } }),
      });
    }
    return route.fulfill({ status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ success: true, data: { cart: { items: [], subtotal: 0, itemCount: 0 }, data: [] } }) });
  });

  await page.goto('/admin/categories');
  await page.getByRole('button', { name: 'Add Category' }).first().click();
  await page.getByLabel('Name *').fill('Seasonal Haircare');
  await page.getByLabel('Description').fill('Seasonal hair and scalp care products.');
  await page.getByRole('button', { name: 'Create category' }).click();

  await expect(page.getByText('Seasonal Haircare')).toBeVisible();
  await expect(page.getByText('/seasonal-haircare')).toBeVisible();
});

test('super admin can open each operational dashboard and inspect its records', async ({ page }) => {
  const superAdmin = { ...admin, role: 'SUPER_ADMIN' };
  const corsHeaders = {
    'Access-Control-Allow-Origin': 'http://127.0.0.1:5174',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-CSRF-Token, x-session-id',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  };
  const pageInfo = { total: 1, page: 1, limit: 50, totalPages: 1, hasNext: false, hasPrev: false };
  const now = new Date().toISOString();
  const product = {
    id: 'product-admin-e2e', sku: 'ADMIN-E2E-1', name: 'Admin Browser Product', slug: 'admin-browser-product',
    price: 29.99, categoryId: 'category-admin-e2e', category: { name: 'Beauty' }, status: 'ACTIVE',
    isFeatured: false, tags: [], images: [], inventory: { quantity: 8 },
  };
  const order = {
    id: 'order-admin-e2e', orderNumber: 'ORD-ADMIN-E2E', createdAt: now, status: 'CONFIRMED',
    currency: 'USD', total: 29.99, user: { email: 'customer@example.test', firstName: 'Test', lastName: 'Customer' },
  };
  const coupon = {
    id: 'coupon-admin-e2e', code: 'WELCOME10', type: 'PERCENTAGE', value: 10, usageCount: 2,
    startsAt: now, expiresAt: new Date(Date.now() + 86400000).toISOString(), isActive: true,
  };
  const audit = {
    id: 'audit-admin-e2e', action: 'PRODUCT_UPDATED', entity: 'Product', entityId: product.id,
    oldValues: null, newValues: { price: 29.99 }, createdAt: now,
    user: { email: 'admin@example.test', firstName: 'Demo', lastName: 'Admin' },
  };
  const products = [product];
  const coupons = [coupon];
  const customer = {
    id: 'customer-admin-e2e', firstName: 'Test', lastName: 'Customer', email: 'customer@example.test',
    role: 'CUSTOMER', status: 'ACTIVE', createdAt: now,
  };
  const refunds = [{
    id: 'refund-admin-e2e', amount: 29.99, reason: 'Item arrived damaged', status: 'PENDING', createdAt: now,
    order: { id: order.id, orderNumber: order.orderNumber, status: order.status, user: order.user },
    payment: { provider: 'MOCK', status: 'CAPTURED', currency: 'USD' },
  }];
  let savedAdminPermissions: string[] | undefined;

  await page.addInitScript(({ user }) => {
    localStorage.setItem('user', JSON.stringify(user));
  }, { user: superAdmin });
  await page.route('**/api/v1/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });

    let data: unknown = {};
    if (pathname.endsWith('/auth/me')) data = { user: superAdmin };
    else if (pathname.endsWith('/auth/csrf-token')) data = { csrfToken: 'e2e-csrf-token' };
    else if (pathname.endsWith('/analytics/overview')) data = {
      summary: { revenue: 89.97, periodOrders: 3, totalOrders: 12, customers: 8, activeProducts: 24, pendingOrders: 2 },
      dailySales: [], topProducts: [], recentOrders: [order],
    };
    else if (pathname.includes('/users/roles/') && pathname.endsWith('/permissions') && method === 'PATCH') {
      savedAdminPermissions = route.request().postDataJSON().permissions;
      data = { role: { name: 'ADMIN', permissions: [] } };
    }
    else if (pathname.endsWith('/users/roles')) data = {
      roles: [{ name: 'ADMIN', permissions: [{ permission: { name: 'product:read' } }] }],
      permissions: [
        { id: 'permission-product-read', name: 'product:read', description: 'Read products' },
        { id: 'permission-coupon-read', name: 'coupon:read', description: 'Read coupons' },
      ],
    };
    else if (pathname.endsWith('/users/customer-admin-e2e/role') && method === 'PATCH') {
      customer.role = route.request().postDataJSON().role;
      data = { user: customer };
    }
    else if (pathname.endsWith('/users')) data = { data: [customer], meta: pageInfo };
    else if (pathname.endsWith('/products/admin/list')) data = { data: products, meta: { ...pageInfo, total: products.length } };
    else if (/\/products\/admin\/[^/]+$/.test(pathname)) data = { product };
    else if (pathname.endsWith('/products') && method === 'POST') {
      const payload = route.request().postDataJSON();
      const created = {
        ...payload, id: 'product-admin-created', category: { name: 'Beauty' }, images: [],
      };
      products.unshift(created);
      data = { product: created };
    }
    else if (pathname.endsWith('/products')) data = { data: products, meta: { ...pageInfo, total: products.length } };
    else if (pathname.endsWith('/categories')) data = { data: [{ id: 'category-admin-e2e', name: 'Beauty' }], meta: pageInfo };
    else if (pathname.endsWith('/orders/admin/all')) data = { data: [order], meta: pageInfo };
    else if (pathname.includes('/orders/admin/refunds/') && method === 'PATCH') {
      refunds[0].status = route.request().postDataJSON().action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      data = { refund: refunds[0] };
    }
    else if (pathname.endsWith('/orders/admin/refunds')) data = { data: refunds, meta: pageInfo };
    else if (pathname.endsWith('/coupons/admin') && method === 'POST') {
      const created = { ...route.request().postDataJSON(), id: 'coupon-admin-created', usageCount: 0 };
      coupons.unshift(created);
      data = { coupon: created };
    }
    else if (pathname.endsWith('/coupons/admin')) data = { data: coupons, meta: { ...pageInfo, total: coupons.length } };
    else if (pathname.endsWith('/audit-logs')) data = { data: [audit], meta: pageInfo };
    else if (pathname.endsWith('/cart')) data = { cart: { items: [], subtotal: 0, itemCount: 0 } };

    return route.fulfill({
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ success: true, data }),
    });
  });

  const adminPages = [
    { path: '/admin/products', heading: 'Products', record: 'Admin Browser Product' },
    { path: '/admin/orders', heading: 'Orders', record: 'ORD-ADMIN-E2E' },
    { path: '/admin/customers', heading: 'Customers & access', record: 'customer@example.test' },
    { path: '/admin/coupons', heading: 'Coupons', record: 'WELCOME10' },
    { path: '/admin/analytics', heading: 'Store analytics', record: '$89.97' },
    { path: '/admin/audit-logs', heading: 'Audit history', record: 'PRODUCT_UPDATED' },
  ];

  for (const adminPage of adminPages) {
    await page.goto(adminPage.path);
    await expect(page.getByRole('heading', { name: adminPage.heading, exact: true })).toBeVisible();
    await expect(page.getByText(adminPage.record, { exact: false }).first()).toBeVisible();
  }

  await page.goto('/admin/products');
  await page.getByRole('button', { name: 'Add Product' }).click();
  await page.getByLabel('SKU *').fill('ADMIN-CREATED-1');
  await page.getByLabel('Name *').fill('New Admin Product');
  await page.getByLabel('Slug *').fill('new-admin-product');
  await page.getByLabel('Category *').selectOption('category-admin-e2e');
  await page.getByLabel('Price *').fill('39.99');
  await page.getByRole('button', { name: 'Create product' }).click();
  await expect(page.getByText('New Admin Product')).toBeVisible();

  await page.goto('/admin/coupons');
  await page.getByLabel('Code').fill('SPRING15');
  await page.getByLabel('Discount percent').fill('15');
  await page.getByRole('button', { name: 'Create coupon' }).click();
  await expect(page.getByText('SPRING15')).toBeVisible();

  await page.goto('/admin/orders');
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('cell', { name: 'APPROVED' })).toBeVisible();

  await page.goto('/admin/customers');
  await page.getByRole('row').filter({ hasText: 'customer@example.test' }).getByRole('combobox').nth(0).selectOption('ADMIN');
  await expect(page.getByRole('row').filter({ hasText: 'customer@example.test' }).getByRole('combobox').nth(0)).toHaveValue('ADMIN');
  await page.getByRole('checkbox', { name: /coupon:read/ }).check();
  await page.getByRole('button', { name: 'Save permissions' }).click();
  await expect(page.getByText('Permissions saved')).toBeVisible();
  expect(savedAdminPermissions).toEqual(['product:read', 'coupon:read']);
});
