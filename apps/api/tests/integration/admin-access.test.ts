import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { UserRole } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import supertest from 'supertest';
import { app } from '../../src/index';
import {
  cleanupTestData,
  closeTestConnections,
  createTestSuperAdmin,
  createTestUser,
  loginTestUser,
  seedTestRbac,
} from '../utils/test-utils';

const request = supertest(app);

describe('Admin access, RBAC, analytics, and audit integration tests', () => {
  let customerToken: string;
  let adminToken: string;
  let superAdminToken: string;
  let superAdminId: string;

  beforeEach(async () => {
    await cleanupTestData();
    await seedTestRbac();
    await createTestUser({ email: 'rbac-customer@example.com' });
    await createTestUser({ email: 'rbac-admin@example.com', role: UserRole.ADMIN });
    const superAdmin = await createTestSuperAdmin();
    superAdminId = superAdmin.id;
    ({ accessToken: customerToken } = await loginTestUser('rbac-customer@example.com', 'Test123!'));
    ({ accessToken: adminToken } = await loginTestUser('rbac-admin@example.com', 'Test123!'));
    ({ accessToken: superAdminToken } = await loginTestUser('superadmin@test.com', 'Test123!'));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  it('applies database-backed permissions and protects customer, analytics, and audit routes', async () => {
    const customer = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${customerToken}`),
    };
    const admin = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${adminToken}`),
    };
    const superAdmin = {
      get: (path: string) => request.get(path).set('Authorization', `Bearer ${superAdminToken}`),
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${superAdminToken}`),
    };

    await customer.get('/api/v1/analytics/overview').expect(403);
    await customer.get('/api/v1/audit-logs').expect(403);
    await customer.get('/api/v1/payments/admin/all').expect(403);
    await admin.get('/api/v1/orders/admin/all').expect(403);
    await admin.get('/api/v1/products/admin/list').expect(403);

    const roles = await superAdmin.get('/api/v1/users/roles').expect(200);
    expect(roles.body.data.roles.some((role: { name: string }) => role.name === 'ADMIN')).toBe(true);
    const permissionUpdate = await superAdmin.patch('/api/v1/users/roles/ADMIN/permissions')
      .send({ permissions: ['coupon:read', 'order:read', 'user:read', 'analytics:read', 'audit:read', 'product:read'] })
      .expect(200);
    expect(permissionUpdate.body.data.role.permissions).toHaveLength(6);
    const roleAudit = await superAdmin.get('/api/v1/audit-logs?limit=20&entity=Role&action=ROLE_PERMISSIONS_UPDATED').expect(200);
    expect(roleAudit.body.data.data.some((entry: { action: string }) => entry.action === 'ROLE_PERMISSIONS_UPDATED')).toBe(true);

    await admin.get('/api/v1/coupons/admin').expect(200);
    await admin.get('/api/v1/orders/admin/all').expect(200);
    await admin.get('/api/v1/payments/admin/all').expect(200);
    await admin.get('/api/v1/products/admin/list').expect(200);
    await admin.get('/api/v1/payments/admin/all?limit=101').expect(400);
    await admin.get('/api/v1/users').expect(200);
    const analytics = await admin.get('/api/v1/analytics/overview?days=30').expect(200);
    expect(analytics.body.data.summary).toMatchObject({ totalOrders: 0, customers: 1, activeProducts: 0 });
    const analyticsDates = analytics.body.data.dailySales.map((day: { date: string }) => day.date);
    expect(analyticsDates).toHaveLength(30);
    expect(analyticsDates.at(-1)).toBe(new Date(analytics.body.data.to).toISOString().slice(0, 10));
    expect(new Set(analyticsDates).size).toBe(30);
    await admin.get('/api/v1/audit-logs').expect(200);

    await superAdmin.patch('/api/v1/users/roles/ADMIN/permissions')
      .send({ permissions: ['coupon:read'] })
      .expect(200);
    await admin.get('/api/v1/coupons/admin').expect(200);
    await admin.get('/api/v1/orders/admin/all').expect(403);
    await admin.get('/api/v1/analytics/overview').expect(403);
    await admin.get('/api/v1/audit-logs').expect(403);
    await customer.get('/api/v1/coupons/admin').expect(403);
  });

  it('prevents the only super-admin from losing their own access', async () => {
    const superAdmin = {
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${superAdminToken}`),
      delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${superAdminToken}`),
    };

    await superAdmin.patch(`/api/v1/users/${superAdminId}/role`)
      .send({ role: UserRole.ADMIN })
      .expect(403);
    await superAdmin.patch(`/api/v1/users/${superAdminId}/status`)
      .send({ status: 'INACTIVE' })
      .expect(403);
    await superAdmin.delete(`/api/v1/users/${superAdminId}`).expect(403);

    const persistedSuperAdmin = await prisma.user.findUnique({
      where: { id: superAdminId },
      select: { role: true, status: true, deletedAt: true },
    });
    expect(persistedSuperAdmin).toMatchObject({ role: UserRole.SUPER_ADMIN, status: 'ACTIVE', deletedAt: null });
  });

  it('revokes existing credentials when an account is disabled, even if it is later reactivated', async () => {
    const customer = await createTestUser({ email: 'revoked-customer@example.com' });
    const { accessToken } = await loginTestUser(customer.email, 'Test123!');
    await prisma.passwordResetToken.create({
      data: {
        userId: customer.id,
        token: 'test-reset-token-hash',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const superAdmin = {
      patch: (path: string) => request.patch(path).set('Authorization', `Bearer ${superAdminToken}`),
      delete: (path: string) => request.delete(path).set('Authorization', `Bearer ${superAdminToken}`),
    };

    await superAdmin.patch(`/api/v1/users/${customer.id}/status`).send({ status: 'INACTIVE' }).expect(200);

    const sessions = await prisma.session.findMany({ where: { userId: customer.id } });
    const refreshTokens = await prisma.refreshToken.findMany({ where: { userId: customer.id } });
    const resetTokens = await prisma.passwordResetToken.findMany({ where: { userId: customer.id } });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((session) => session.expiresAt.getTime() <= Date.now())).toBe(true);
    expect(refreshTokens.length).toBeGreaterThan(0);
    expect(refreshTokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(resetTokens).toHaveLength(1);
    expect(resetTokens[0].usedAt).not.toBeNull();

    await superAdmin.patch(`/api/v1/users/${customer.id}/status`).send({ status: 'ACTIVE' }).expect(200);
    await request.get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`).expect(401);

    await prisma.passwordResetToken.create({
      data: {
        userId: customer.id,
        token: 'test-reset-token-hash-after-reactivation',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await superAdmin.delete(`/api/v1/users/${customer.id}`).expect(200);
    const deletedUser = await prisma.user.findUnique({ where: { id: customer.id }, select: { status: true, deletedAt: true } });
    const deletedResetTokens = await prisma.passwordResetToken.findMany({ where: { userId: customer.id } });
    expect(deletedUser?.status).toBe('INACTIVE');
    expect(deletedUser?.deletedAt).not.toBeNull();
    expect(deletedResetTokens.every((token) => token.usedAt !== null)).toBe(true);
  });

  it('revokes all credentials and reset links when a customer deletes their own account', async () => {
    const customer = await createTestUser({ email: 'self-delete-customer@example.com' });
    const { accessToken } = await loginTestUser(customer.email, 'Test123!');
    await prisma.passwordResetToken.create({
      data: {
        userId: customer.id,
        token: 'self-delete-reset-token-hash',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    await request.delete('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const sessions = await prisma.session.findMany({ where: { userId: customer.id } });
    const refreshTokens = await prisma.refreshToken.findMany({ where: { userId: customer.id } });
    const resetTokens = await prisma.passwordResetToken.findMany({ where: { userId: customer.id } });
    expect(sessions.every((session) => session.expiresAt.getTime() <= Date.now())).toBe(true);
    expect(refreshTokens.every((token) => token.revokedAt !== null)).toBe(true);
    expect(resetTokens.every((token) => token.usedAt !== null)).toBe(true);
  });
});
