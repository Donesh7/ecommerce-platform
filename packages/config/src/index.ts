// Shared configuration for the e-commerce platform

import { z } from 'zod';
import { isAbsolute } from 'node:path';

const environmentBoolean = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return value;
}, z.boolean());

// ============================================
// Environment Schema
// ============================================

const envSchema = z.object({
  // App
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  API_URL: z.string().url().default('http://localhost:3000'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Redis
  REDIS_URL: z.string().url().default('redis://localhost:6379'),

  // Auth
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),

  // Cookies
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: environmentBoolean.default(false),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  // Email
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.preprocess(
    (value) => value === '' || value === null ? undefined : value,
    z.coerce.number().int().min(1).max(65535).optional()
  ),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: environmentBoolean.default(false),
  EMAIL_FROM: z.string().email().default('noreply@example.com'),

  // Hugging Face Inference Providers chatbot
  HF_TOKEN: z.string().optional(),
  HF_MODEL: z.string().min(1).default('Qwen/Qwen3-14B'),

  // Local payment interface
  MOCK_PAYMENT_ENABLED: environmentBoolean.default(true),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  USER_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000), // 1 minute
  USER_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),

  // File Upload
  MAX_FILE_SIZE: z.coerce.number().int().positive().max(20 * 1024 * 1024).default(5242880), // 5MB, capped at 20MB
  UPLOAD_DIR: z.string().default('./uploads'),

  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'verbose', 'debug', 'silly']).default('info'),
  LOG_FORMAT: z.enum(['json', 'pretty']).default('pretty'),

  // CORS
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  CORS_CREDENTIALS: environmentBoolean.default(true),

  // Security
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(31).default(12),
  ARGON2_MEMORY_COST: z.coerce.number().int().positive().default(65536),
  ARGON2_TIME_COST: z.coerce.number().int().positive().default(3),
  ARGON2_PARALLELISM: z.coerce.number().int().positive().default(4),

  // Pagination
  DEFAULT_PAGE_SIZE: z.coerce.number().int().positive().default(20),
  MAX_PAGE_SIZE: z.coerce.number().int().positive().default(100),
}).superRefine((environment, context) => {
  if (new Set([environment.JWT_SECRET, environment.JWT_REFRESH_SECRET, environment.SESSION_SECRET]).size !== 3) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_SECRET, JWT_REFRESH_SECRET, and SESSION_SECRET must be different values',
    });
  }
  if (Boolean(environment.SMTP_HOST) !== Boolean(environment.SMTP_PORT)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['SMTP_PORT'],
      message: 'SMTP_HOST and SMTP_PORT must be configured together',
    });
  }
  if (Boolean(environment.SMTP_USER) !== Boolean(environment.SMTP_PASS)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['SMTP_PASS'],
      message: 'SMTP_USER and SMTP_PASS must be configured together',
    });
  }
  if (environment.DEFAULT_PAGE_SIZE > environment.MAX_PAGE_SIZE) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['DEFAULT_PAGE_SIZE'],
      message: 'DEFAULT_PAGE_SIZE cannot exceed MAX_PAGE_SIZE',
    });
  }
  if (environment.NODE_ENV === 'production' && !environment.COOKIE_SECURE) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['COOKIE_SECURE'],
      message: 'COOKIE_SECURE must be true in production',
    });
  }
  if (environment.COOKIE_SAME_SITE === 'none' && !environment.COOKIE_SECURE) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['COOKIE_SECURE'],
      message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is none',
    });
  }
  if (environment.NODE_ENV === 'production') {
    if (!isAbsolute(environment.UPLOAD_DIR)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['UPLOAD_DIR'],
        message: 'UPLOAD_DIR must be an absolute path mounted on persistent storage in production',
      });
    }

    if (!environment.CORS_CREDENTIALS) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_CREDENTIALS'],
        message: 'CORS_CREDENTIALS must be true in production because browser authentication uses cookies',
      });
    }

    const placeholderSecret = /\b(your|change[\s_-]*me|replace[\s_-]*me|example|placeholder|password|secret|default|demo|test)\b/i;
    for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET'] as const) {
      if (placeholderSecret.test(environment[key])) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} must be replaced with a randomly generated production secret`,
        });
      }
    }

    const emailFromDomain = environment.EMAIL_FROM.split('@').at(-1)?.toLowerCase();
    if (environment.SMTP_HOST && ['example.com', 'example.net', 'example.org', 'localhost'].includes(emailFromDomain || '')) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_FROM'],
        message: 'EMAIL_FROM must use a verified, non-example sender domain when production SMTP is enabled',
      });
    }

    for (const key of ['APP_URL', 'API_URL'] as const) {
      if (new URL(environment[key]).protocol !== 'https:') {
        context.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `${key} must use HTTPS in production` });
      }
    }

    const serviceUrls = [
      { key: 'DATABASE_URL', value: environment.DATABASE_URL, protocols: ['mysql:'] },
      { key: 'REDIS_URL', value: environment.REDIS_URL, protocols: ['redis:', 'rediss:'] },
    ];
    for (const service of serviceUrls) {
      try {
        const parsed = new URL(service.value);
        const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
        const localHost = hostname === 'localhost' || hostname === '::1' || hostname === '0.0.0.0' ||
          /^127(?:\.\d{1,3}){3}$/.test(hostname);
        if (localHost || !service.protocols.includes(parsed.protocol)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: [service.key],
            message: `${service.key} must use the expected protocol and a non-local service host in production`,
          });
        }
      } catch {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: [service.key],
          message: `${service.key} must be a valid remote service URL in production`,
        });
      }
    }

    const origins = environment.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);
    if (!origins.length || origins.includes('*') || origins.some((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol !== 'https:' || parsed.origin !== origin;
      } catch {
        return true;
      }
    })) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message: 'Production CORS_ORIGIN must contain exact HTTPS origins, not wildcard or paths',
      });
    }
  }
});

// ============================================
// Config Object
// ============================================

export type EnvConfig = z.infer<typeof envSchema>;

let cachedConfig: EnvConfig | null = null;

export function getConfig(): EnvConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('❌ Invalid environment configuration:');
    console.error(result.error.flatten().fieldErrors);
    throw new Error('Invalid environment configuration');
  }

  cachedConfig = result.data;
  return cachedConfig;
}

export function resetConfig(): void {
  cachedConfig = null;
}

// ============================================
// Derived Configurations
// ============================================

export const config = {
  get app() {
    const c = getConfig();
    return {
      env: c.NODE_ENV,
      url: c.APP_URL,
      apiUrl: c.API_URL,
      port: c.PORT,
      isDevelopment: c.NODE_ENV === 'development',
      isProduction: c.NODE_ENV === 'production',
      isTest: c.NODE_ENV === 'test',
    };
  },

  get database() {
    const c = getConfig();
    return {
      url: c.DATABASE_URL,
    };
  },

  get redis() {
    const c = getConfig();
    return {
      url: c.REDIS_URL,
    };
  },

  get auth() {
    const c = getConfig();
    return {
      jwtSecret: c.JWT_SECRET,
      jwtRefreshSecret: c.JWT_REFRESH_SECRET,
      accessTokenExpiry: c.JWT_ACCESS_EXPIRY,
      refreshTokenExpiry: c.JWT_REFRESH_EXPIRY,
      sessionSecret: c.SESSION_SECRET,
      googleClientId: c.GOOGLE_CLIENT_ID,
    };
  },

  get cookies() {
    const c = getConfig();
    return {
      domain: c.COOKIE_DOMAIN || undefined,
      secure: c.COOKIE_SECURE,
      sameSite: c.COOKIE_SAME_SITE,
      httpOnly: true,
      path: '/',
    };
  },

  get email() {
    const c = getConfig();
    return {
      host: c.SMTP_HOST,
      port: c.SMTP_PORT,
      user: c.SMTP_USER,
      pass: c.SMTP_PASS,
      secure: c.SMTP_SECURE,
      from: c.EMAIL_FROM,
      enabled: !!(c.SMTP_HOST && c.SMTP_PORT),
    };
  },

  get chatbot() {
    const c = getConfig();
    return {
      token: c.HF_TOKEN,
      model: c.HF_MODEL,
      enabled: Boolean(c.HF_TOKEN),
    };
  },

  get payment() {
    const c = getConfig();
    return {
      mock: {
        enabled: c.MOCK_PAYMENT_ENABLED,
      },
    };
  },

  get rateLimit() {
    const c = getConfig();
    return {
      windowMs: c.RATE_LIMIT_WINDOW_MS,
      maxRequests: c.RATE_LIMIT_MAX_REQUESTS,
      authMax: c.AUTH_RATE_LIMIT_MAX,
      userWindowMs: c.USER_RATE_LIMIT_WINDOW_MS,
      userMax: c.USER_RATE_LIMIT_MAX,
    };
  },

  get upload() {
    const c = getConfig();
    return {
      maxFileSize: c.MAX_FILE_SIZE,
      uploadDir: c.UPLOAD_DIR,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    };
  },

  get logging() {
    const c = getConfig();
    return {
      level: c.LOG_LEVEL,
      format: c.LOG_FORMAT,
    };
  },

  get cors() {
    const c = getConfig();
    return {
      origin: c.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: c.CORS_CREDENTIALS,
    };
  },

  get security() {
    const c = getConfig();
    return {
      bcryptRounds: c.BCRYPT_ROUNDS,
      argon2: {
        memoryCost: c.ARGON2_MEMORY_COST,
        timeCost: c.ARGON2_TIME_COST,
        parallelism: c.ARGON2_PARALLELISM,
      },
    };
  },

  get pagination() {
    const c = getConfig();
    return {
      defaultPageSize: c.DEFAULT_PAGE_SIZE,
      maxPageSize: c.MAX_PAGE_SIZE,
    };
  },
};

// ============================================
// Constants
// ============================================

export const CONSTANTS = {
  // Token
  ACCESS_TOKEN_COOKIE_NAME: 'access_token',
  REFRESH_TOKEN_COOKIE_NAME: 'refresh_token',
  CSRF_TOKEN_COOKIE_NAME: 'csrf_token',
  CSRF_HEADER_NAME: 'x-csrf-token',

  // Session
  SESSION_COOKIE_NAME: 'session_id',

  // Headers
  REQUEST_ID_HEADER: 'x-request-id',
  IDEMPOTENCY_KEY_HEADER: 'x-idempotency-key',

  // Roles
  ROLES: {
    CUSTOMER: 'CUSTOMER' as const,
    ADMIN: 'ADMIN' as const,
    SUPER_ADMIN: 'SUPER_ADMIN' as const,
  },

  // Permissions
  PERMISSIONS: {
    // Products
    PRODUCT_CREATE: 'product:create',
    PRODUCT_READ: 'product:read',
    PRODUCT_UPDATE: 'product:update',
    PRODUCT_DELETE: 'product:delete',
    // Categories
    CATEGORY_CREATE: 'category:create',
    CATEGORY_READ: 'category:read',
    CATEGORY_UPDATE: 'category:update',
    CATEGORY_DELETE: 'category:delete',
    // Orders
    ORDER_CREATE: 'order:create',
    ORDER_READ: 'order:read',
    ORDER_UPDATE: 'order:update',
    ORDER_DELETE: 'order:delete',
    ORDER_REFUND: 'order:refund',
    // Users
    USER_CREATE: 'user:create',
    USER_READ: 'user:read',
    USER_UPDATE: 'user:update',
    USER_DELETE: 'user:delete',
    // Coupons
    COUPON_CREATE: 'coupon:create',
    COUPON_READ: 'coupon:read',
    COUPON_UPDATE: 'coupon:update',
    COUPON_DELETE: 'coupon:delete',
    // Analytics
    ANALYTICS_READ: 'analytics:read',
    // Settings
    SETTINGS_READ: 'settings:read',
    SETTINGS_UPDATE: 'settings:update',
    // Audit
    AUDIT_READ: 'audit:read',
  },

  // Role Permissions Map
  ROLE_PERMISSIONS: {
    CUSTOMER: [
      'product:read',
      'category:read',
      'order:create',
      'order:read',
    ] as const,
    ADMIN: [
      'product:create',
      'product:read',
      'product:update',
      'product:delete',
      'category:create',
      'category:read',
      'category:update',
      'category:delete',
      'order:read',
      'order:update',
      'order:refund',
      'user:read',
      'user:update',
      'coupon:create',
      'coupon:read',
      'coupon:update',
      'coupon:delete',
      'analytics:read',
      'settings:read',
      'audit:read',
    ] as const,
    SUPER_ADMIN: [
      'product:create',
      'product:read',
      'product:update',
      'product:delete',
      'category:create',
      'category:read',
      'category:update',
      'category:delete',
      'order:create',
      'order:read',
      'order:update',
      'order:delete',
      'order:refund',
      'user:create',
      'user:read',
      'user:update',
      'user:delete',
      'coupon:create',
      'coupon:read',
      'coupon:update',
      'coupon:delete',
      'analytics:read',
      'settings:read',
      'settings:update',
      'audit:read',
    ] as const,
  },

  // Order Status Transitions
  ORDER_STATUS_TRANSITIONS: {
    PENDING: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['PROCESSING', 'CANCELLED'],
    PROCESSING: ['SHIPPED', 'CANCELLED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
    CANCELLED: [],
    REFUNDED: [],
    PARTIALLY_REFUNDED: ['REFUNDED'],
  },

  // Payment Status Transitions
  PAYMENT_STATUS_TRANSITIONS: {
    PENDING: ['AUTHORIZED', 'FAILED', 'VOIDED'],
    AUTHORIZED: ['CAPTURED', 'VOIDED'],
    CAPTURED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
    FAILED: [],
    REFUNDED: [],
    PARTIALLY_REFUNDED: ['REFUNDED'],
    VOIDED: [],
  },

  // Refund Status Transitions
  REFUND_STATUS_TRANSITIONS: {
    PENDING: ['APPROVED', 'REJECTED'],
    APPROVED: ['PROCESSING'],
    REJECTED: [],
    PROCESSING: ['COMPLETED', 'FAILED'],
    COMPLETED: [],
    FAILED: ['PROCESSING'],
  },

  // Default Values
  DEFAULTS: {
    CURRENCY: 'INR' as const,
    TAX_RATE: 0,
    SHIPPING_FREE_THRESHOLD: 100,
    LOW_STOCK_THRESHOLD: 10,
    CART_EXPIRY_DAYS: 30,
    SESSION_EXPIRY_DAYS: 7,
    REFRESH_TOKEN_EXPIRY_DAYS: 7,
    ACCESS_TOKEN_EXPIRY_MINUTES: 15,
    EMAIL_VERIFICATION_EXPIRY_HOURS: 24,
    PASSWORD_RESET_EXPIRY_HOURS: 1,
    MAX_LOGIN_ATTEMPTS: 5,
    LOCKOUT_DURATION_MINUTES: 15,
  },
} as const;

// ============================================
// Helper Functions
// ============================================

export function canTransition(
  currentStatus: string,
  newStatus: string,
  transitions: Record<string, string[]>
): boolean {
  const allowed = transitions[currentStatus] || [];
  return allowed.includes(newStatus);
}

export function getRolePermissions(role: string): readonly string[] {
  return CONSTANTS.ROLE_PERMISSIONS[role as keyof typeof CONSTANTS.ROLE_PERMISSIONS] || [];
}

export function hasPermission(userRole: string, permission: string): boolean {
  const permissions = getRolePermissions(userRole);
  return permissions.includes(permission) || userRole === CONSTANTS.ROLES.SUPER_ADMIN;
}

export function formatCurrency(amount: number, currency: string = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function calculateTax(subtotal: number, taxRate: number = CONSTANTS.DEFAULTS.TAX_RATE): number {
  return Math.round(subtotal * taxRate * 100) / 100;
}

export function calculateShipping(
  subtotal: number,
  freeThreshold: number = CONSTANTS.DEFAULTS.SHIPPING_FREE_THRESHOLD
): number {
  return subtotal >= freeThreshold ? 0 : 9.99;
}

export function calculateDiscount(
  subtotal: number,
  couponType: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING',
  value: number,
  maxDiscount?: number
): number {
  let discount = 0;

  switch (couponType) {
    case 'PERCENTAGE':
      discount = (subtotal * value) / 100;
      break;
    case 'FIXED_AMOUNT':
      discount = value;
      break;
    case 'FREE_SHIPPING':
      discount = calculateShipping(subtotal);
      break;
  }

  if (maxDiscount && discount > maxDiscount) {
    discount = maxDiscount;
  }

  return Math.round(discount * 100) / 100;
}

export function generateOrderNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `ORD-${timestamp}-${random}`;
}

export function generateSKU(prefix: string = 'SKU'): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
}
