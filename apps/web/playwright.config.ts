import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5174',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'pnpm --filter=api test:e2e:server',
      url: 'http://127.0.0.1:3001/health/ready',
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        E2E_DATABASE_URL: process.env.E2E_DATABASE_URL || 'mysql://ecommerce:ecommerce123@127.0.0.1:3306/ecommerce_e2e_test?schema=public',
        PORT: '3001',
        API_URL: 'http://127.0.0.1:3001',
        CORS_ORIGIN: 'http://127.0.0.1:5174',
        NODE_ENV: 'test',
        MOCK_PAYMENT_ENABLED: 'true',
        COOKIE_DOMAIN: '',
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'lax',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: '1025',
        SMTP_USER: '',
        SMTP_PASS: '',
        SMTP_SECURE: 'false',
        EMAIL_FROM: 'noreply@example.com',
      },
    },
    {
      command: 'pnpm --filter @ecommerce/web exec vite --host 127.0.0.1 --port 5174',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        VITE_API_URL: 'http://127.0.0.1:3001',
      },
    },
  ],
});
