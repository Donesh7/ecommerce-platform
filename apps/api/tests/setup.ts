// Test Setup - Global test configuration (only for integration tests)

import { beforeAll, afterAll, afterEach, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import path from 'path';

// Extend default timeout
vi.setConfig({ testTimeout: 30000 });

// Set test configuration before test modules import the API app or Prisma client.
const isIntegrationTest = process.env.INTEGRATION_TEST === 'true';
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || 'mysql://ecommerce:ecommerce123@localhost:3306/ecommerce_test?schema=public';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.PORT = '3000';
process.env.JWT_SECRET = 'test-jwt-secret-min-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-min-32-characters-long';
process.env.SESSION_SECRET = 'test-session-secret-min-32-characters-long';
process.env.MOCK_PAYMENT_ENABLED = 'true';
const useMailpitForEmailTest = process.env.PASSWORD_RESET_SMTP_TEST === 'true';
process.env.SMTP_HOST = useMailpitForEmailTest ? '127.0.0.1' : '';
process.env.SMTP_PORT = useMailpitForEmailTest ? '1025' : '';
process.env.SMTP_USER = '';
process.env.SMTP_PASS = '';
process.env.SMTP_SECURE = 'false';
process.env.EMAIL_FROM = 'noreply@example.com';

// Global test database URL (uses separate test database)
const parsedTestDatabaseUrl = new URL(TEST_DATABASE_URL);
if (!['localhost', '127.0.0.1', '::1'].includes(parsedTestDatabaseUrl.hostname) || !parsedTestDatabaseUrl.pathname.endsWith('/ecommerce_test')) {
  throw new Error('TEST_DATABASE_URL must point to the local ecommerce_test database; integration tests can erase its data.');
}

// Global Prisma client for tests
let prisma: PrismaClient;

beforeAll(async () => {
  if (isIntegrationTest) {
    // Initialize Prisma client
    prisma = new PrismaClient({
      log: ['error'],
    });

    // Create test database schema (push)
    try {
      execSync('pnpm exec prisma db push --schema prisma/schema.prisma --accept-data-loss', {
        cwd: path.resolve(__dirname, '..'),
        env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
        stdio: 'ignore',
      });
    } catch (error) {
      console.warn('Could not push test schema:', error);
    }
  }
});

afterAll(async () => {
  // Clean up
  if (prisma) {
    await prisma.$disconnect();
  }
});

afterEach(async () => {
  // Clean up after each test
  vi.clearAllMocks();
});

// Export test utilities
export const testPrisma = prisma;
