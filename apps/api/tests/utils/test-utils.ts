// Test Utilities

import { PrismaClient, User, UserRole, UserStatus, Product, ProductStatus, Category, Address, AddressType } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import { v4 as uuidv4 } from 'uuid';
import { faker } from '@faker-js/faker';
import supertest from 'supertest';
import { app } from '../../src/index';

// Test database client
const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.DATABASE_URL },
  },
});

// ============================================
// Factory Functions
// ============================================

export async function createTestUser(overrides: Partial<{
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
}> = {}): Promise<User & { password: string }> {
  const password = overrides.password || 'Test123!';
  const passwordHash = await hash(password, {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const user = await prisma.user.create({
    data: {
      email: overrides.email || faker.internet.email().toLowerCase(),
      passwordHash,
      firstName: overrides.firstName || faker.person.firstName(),
      lastName: overrides.lastName || faker.person.lastName(),
      role: overrides.role || UserRole.CUSTOMER,
      status: overrides.status || UserStatus.ACTIVE,
      emailVerified: overrides.emailVerified ?? true,
    },
  });

  return { ...user, password };
}

export async function createTestAdmin(): Promise<User & { password: string }> {
  return createTestUser({ role: UserRole.ADMIN, email: 'admin@test.com' });
}

export async function createTestSuperAdmin(): Promise<User & { password: string }> {
  return createTestUser({ role: UserRole.SUPER_ADMIN, email: 'superadmin@test.com' });
}

export async function seedTestRbac(): Promise<void> {
  for (const roleName of Object.values(UserRole)) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, description: `Test ${roleName.toLowerCase()} role` },
    });
  }
  const permissionNames = [
    'product:read', 'product:create', 'product:update', 'product:delete',
    'category:read', 'category:create', 'category:update', 'category:delete',
    'order:read', 'order:update', 'order:refund', 'user:read', 'user:update',
    'coupon:read', 'coupon:create', 'coupon:update', 'coupon:delete',
    'analytics:read', 'audit:read',
  ];
  for (const name of permissionNames) {
    await prisma.permission.upsert({
      where: { name },
      update: {},
      create: { name, description: `Test ${name} permission` },
    });
  }
}

export async function createTestCategory(overrides: Partial<{
  name: string;
  slug: string;
  parentId: string | null;
}> = {}): Promise<Category> {
  const name = overrides.name || `${faker.commerce.department()} ${uuidv4().slice(0, 8)}`;
  const slug = overrides.slug || name.toLowerCase().replace(/\s+/g, '-');

  return prisma.category.create({
    data: {
      name,
      slug,
      parentId: overrides.parentId,
      isActive: true,
      sortOrder: 0,
    },
  });
}

export async function createTestProduct(overrides: Partial<{
  name: string;
  sku: string;
  price: number;
  categoryId: string;
  status: ProductStatus;
  inventoryQty: number;
}> = {}): Promise<Product> {
  const category = overrides.categoryId
    ? await prisma.category.findUnique({ where: { id: overrides.categoryId } })
    : await createTestCategory();

  if (!category) throw new Error('Category not found');

  const name = overrides.name || faker.commerce.productName();
  const sku = overrides.sku || `SKU-${uuidv4().slice(0, 8).toUpperCase()}`;

  return prisma.product.create({
    data: {
      sku,
      name,
      slug: name.toLowerCase().replace(/\s+/g, '-'),
      description: faker.commerce.productDescription(),
      price: overrides.price || faker.number.float({ min: 10, max: 1000, fractionDigits: 2 }),
      categoryId: category.id,
      status: overrides.status || ProductStatus.ACTIVE,
      isFeatured: false,
      tags: [],
      inventory: {
        create: {
          quantity: overrides.inventoryQty ?? 100,
          lowStockThreshold: 10,
          trackQuantity: true,
          allowBackorder: false,
        },
      },
    },
    include: { inventory: true },
  });
}

export async function createTestAddress(userId: string, overrides: Partial<{
  type: AddressType;
  isDefault: boolean;
}> = {}): Promise<Address> {
  return prisma.address.create({
    data: {
      userId,
      type: overrides.type || AddressType.SHIPPING,
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      street: faker.location.streetAddress(),
      city: faker.location.city(),
      state: faker.location.state(),
      postalCode: faker.location.zipCode(),
      country: 'USA',
      phone: '+15555550123',
      isDefault: overrides.isDefault ?? true,
    },
  });
}

// ============================================
// Authentication Helpers
// ============================================

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export function getSetCookieHeaders(response: supertest.Response): string[] {
  const header = response.headers['set-cookie'];
  return Array.isArray(header) ? header : typeof header === 'string' ? [header] : [];
}

export async function loginTestUser(email: string, password: string): Promise<AuthTokens> {
  const response = await supertest(app)
    .post('/api/v1/auth/login')
    .set('Cookie', 'csrf_token=test-csrf-token')
    .set('x-csrf-token', 'test-csrf-token')
    .send({ email, password })
    .expect(200);

  const cookies = getSetCookieHeaders(response);
  const accessToken = cookies.find(c => c.startsWith('access_token='))?.split(';')[0].split('=')[1];
  const refreshToken = cookies.find(c => c.startsWith('refresh_token='))?.split(';')[0].split('=')[1];

  // Get user from response body instead of /me endpoint
  const user = response.body.data.user;

  return {
    accessToken: accessToken || '',
    refreshToken: refreshToken || '',
    user,
  };
}

export async function registerTestUser(userData: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}): Promise<AuthTokens> {
  await supertest(app)
    .post('/api/v1/auth/register')
    .set('Cookie', 'csrf_token=test-csrf-token')
    .set('x-csrf-token', 'test-csrf-token')
    .send({ ...userData, phone: userData.phone || '+15555550123' })
    .expect(201);
  return loginTestUser(userData.email, userData.password);
}

export function getAuthHeaders(accessToken: string): Record<string, string> {
  return {
    'Authorization': `Bearer ${accessToken}`,
    'Cookie': `access_token=${accessToken}`,
  };
}

// ============================================
// Cleanup
// ============================================

export async function cleanupTestData(): Promise<void> {
  // Delete in order of dependencies
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.refund.deleteMany();
  await prisma.review.deleteMany();
  await prisma.wishlist.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.couponUsage.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.address.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.session.deleteMany();
  await prisma.emailVerificationToken.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.userRoleRelation.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.user.deleteMany();
  await prisma.setting.deleteMany();
}

export async function closeTestConnections(): Promise<void> {
  await prisma.$disconnect();
}

// ============================================
// Test Assertions
// ============================================

export function expectSuccessResponse(response: supertest.Response, expectedStatus = 200): void {
  expect(response.status).toBe(expectedStatus);
  expect(response.body.success).toBe(true);
  expect(response.body.data).toBeDefined();
}

export function expectErrorResponse(response: supertest.Response, expectedStatus: number, expectedCode?: string): void {
  expect(response.status).toBe(expectedStatus);
  expect(response.body.success).toBe(false);
  expect(response.body.error).toBeDefined();
  if (expectedCode) {
    expect(response.body.error.code).toBe(expectedCode);
  }
}

// Re-export vitest expect
import { expect } from 'vitest';
export { expect };

// ============================================
// Test Data Constants
// ============================================

export const TEST_CONSTANTS = {
  VALID_PASSWORD: 'Test123!',
  INVALID_PASSWORD: 'weak',
  VALID_EMAIL: 'test@example.com',
  INVALID_EMAIL: 'not-an-email',
} as const;
