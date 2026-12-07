import { afterEach, describe, expect, it, vi } from 'vitest';
import { getConfig, resetConfig } from '@ecommerce/config';

const validProductionEnvironment = {
  NODE_ENV: 'production',
  APP_URL: 'https://shop.example.com',
  API_URL: 'https://api.example.com',
  PORT: '3000',
  DATABASE_URL: 'mysql://ecommerce:unit-only@mysql.internal:3306/ecommerce?schema=public',
  REDIS_URL: 'redis://redis.internal:6379',
  JWT_SECRET: '8b3d19f0a6c2e7d45b1f90a3c6e8d2a74f1b5c9e0a3d6f82',
  JWT_REFRESH_SECRET: '3e7a1c9f5d2b8e40a6c3f1d9b7e5a2c84d0f6b3e9a1c7d52',
  SESSION_SECRET: '5d0a8f3c1e7b9a42d6f0c5e3b8a1d7f294e6c0b5a3f8d1e7',
  COOKIE_SECURE: 'true',
  COOKIE_SAME_SITE: 'none',
  CORS_ORIGIN: 'https://shop.example.com',
  UPLOAD_DIR: '/data/uploads',
};

function setProductionEnvironment(overrides: Record<string, string> = {}) {
  for (const [name, value] of Object.entries({ ...validProductionEnvironment, ...overrides })) {
    vi.stubEnv(name, value);
  }
  resetConfig();
}

afterEach(() => {
  resetConfig();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('production environment security validation', () => {
  it('accepts HTTPS origins, secure cross-site cookies, and distinct secrets', () => {
    setProductionEnvironment();

    const result = getConfig();

    expect(result.COOKIE_SECURE).toBe(true);
    expect(result.COOKIE_SAME_SITE).toBe('none');
    expect(result.CORS_ORIGIN).toBe('https://shop.example.com');
  });

  it('rejects insecure production cookies', () => {
    setProductionEnvironment({ COOKIE_SECURE: 'false' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('rejects disabled credentialed CORS in production', () => {
    setProductionEnvironment({ CORS_CREDENTIALS: 'false' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it.each(['*', 'https://shop.example.com/path'])('rejects invalid production CORS value %s', (corsOrigin) => {
    setProductionEnvironment({ CORS_ORIGIN: corsOrigin });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it.each(['APP_URL', 'API_URL'] as const)('requires %s to use HTTPS in production', (name) => {
    setProductionEnvironment({ [name]: 'http://insecure.example.com' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('requires production uploads to use an absolute persistent-volume path', () => {
    setProductionEnvironment({ UPLOAD_DIR: './uploads' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('rejects reused signing and session secrets', () => {
    setProductionEnvironment({ JWT_REFRESH_SECRET: validProductionEnvironment.JWT_SECRET });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it.each(['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET'] as const)(
    'rejects placeholder-like production %s values',
    (name) => {
      setProductionEnvironment({ [name]: 'your-super-secret-value-that-is-long-enough' });
      vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => getConfig()).toThrow('Invalid environment configuration');
    },
  );

  it.each([
    ['DATABASE_URL', 'mysql://ecommerce:password@127.0.0.1:3306/ecommerce'],
    ['REDIS_URL', 'redis://localhost:6379'],
  ])('rejects local production service URL %s', (name, value) => {
    setProductionEnvironment({ [name]: value });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('requires SMTP host and port to be configured together', () => {
    setProductionEnvironment({ SMTP_HOST: 'smtp.example.com' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('rejects example sender domains when production SMTP is enabled', () => {
    setProductionEnvironment({ SMTP_HOST: 'smtp.provider.net', SMTP_PORT: '587' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => getConfig()).toThrow('Invalid environment configuration');
  });

  it('accepts a configured sender domain when production SMTP is enabled', () => {
    setProductionEnvironment({
      SMTP_HOST: 'smtp.provider.net',
      SMTP_PORT: '587',
      EMAIL_FROM: 'orders@shop.example.com',
    });

    expect(getConfig().EMAIL_FROM).toBe('orders@shop.example.com');
  });
});
