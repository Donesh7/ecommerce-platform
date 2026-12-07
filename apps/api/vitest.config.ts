import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        'tests/',
        '**/*.d.ts',
        'prisma/',
        '**/*.config.ts',
        'src/index.ts',
      ],
    },
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    // Integration setup may run Prisma schema checks against the Docker MySQL service.
    hookTimeout: 60000,
  },
  resolve: {
    alias: {
      '@ecommerce/shared-types': path.resolve(__dirname, '../../packages/shared-types/src'),
      '@ecommerce/validation': path.resolve(__dirname, '../../packages/validation/src'),
      '@ecommerce/config': path.resolve(__dirname, '../../packages/config/src'),
      '@ecommerce/infrastructure': path.resolve(__dirname, '../../packages/infrastructure/src'),
    },
  },
});
