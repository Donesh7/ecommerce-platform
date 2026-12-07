import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { hash } from '@node-rs/argon2';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const database = new URL(databaseUrl);
if (process.env.NODE_ENV !== 'test'
  || !['localhost', '127.0.0.1', '::1'].includes(database.hostname)
  || database.pathname !== '/ecommerce_e2e_test') {
  throw new Error('The E2E admin fixture is restricted to the local ecommerce_e2e_test database.');
}

const prisma = new PrismaClient();
const permissions = [
  'product:read', 'product:create', 'product:update', 'product:delete',
  'category:create', 'category:update', 'category:delete',
  'order:read', 'order:update', 'order:refund', 'user:read', 'user:update',
  'coupon:read', 'coupon:create', 'coupon:update', 'coupon:delete',
  'analytics:read', 'audit:read',
];

async function main() {
  for (const roleName of Object.values(UserRole)) {
    await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, description: `E2E ${roleName.toLowerCase()} role` },
    });
  }
  for (const name of permissions) {
    await prisma.permission.upsert({ where: { name }, update: {}, create: { name, description: `E2E ${name} permission` } });
  }

  const passwordHash = await hash('E2eAdmin!2026', { memoryCost: 65536, timeCost: 3, parallelism: 4 });
  await prisma.user.upsert({
    where: { email: 'admin-e2e@example.test' },
    update: { passwordHash, role: UserRole.SUPER_ADMIN, status: UserStatus.ACTIVE, emailVerified: true },
    create: {
      email: 'admin-e2e@example.test', passwordHash, firstName: 'E2E', lastName: 'Admin',
      role: UserRole.SUPER_ADMIN, status: UserStatus.ACTIVE, emailVerified: true,
    },
  });
}

main().finally(async () => prisma.$disconnect());
