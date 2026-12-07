// Infrastructure utilities for the e-commerce platform

import { PrismaClient } from '@prisma/client';
import { createRequire } from 'node:module';
import winston from 'winston';
import { config } from '@ecommerce/config';

const require = createRequire(import.meta.url);

// ============================================
// Prisma Client (Singleton)
// ============================================

declare global {
  var __prisma: PrismaClient | undefined;
  var __redis: any | undefined;
}

export const prisma = globalThis.__prisma ?? new PrismaClient({
  log: config.app.isDevelopment
    ? ['query', 'error', 'warn']
    : ['error'],
  errorFormat: 'pretty',
});

if (config.app.isDevelopment) {
  globalThis.__prisma = prisma;
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}

// ============================================
// Redis Client (Singleton) - using require to avoid TypeScript issues with ioredis v5
// ============================================

function getRedis(): any {
  if (!globalThis.__redis) {
    globalThis.__redis = new (require('ioredis'))(config.redis.url, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => {
        if (times > 3) {
          return null;
        }
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });
    globalThis.__redis.on('error', (err: Error) => {
      logger.error('Redis connection error', { errorType: err.name || 'UnknownError' });
    });
    globalThis.__redis.on('connect', () => {
      logger.info('Redis connected');
    });
  }
  return globalThis.__redis;
}

export const redis = getRedis();

export async function connectRedis(): Promise<void> {
  const client = getRedis();
  if (client.status === 'wait') {
    await client.connect();
  }
}

export async function disconnectRedis(): Promise<void> {
  await redis.quit();
}

// ============================================
// Logger (Winston)
// ============================================

const logFormat = config.logging.format === 'json'
  ? winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()
    )
  : winston.format.combine(
      winston.format.colorize(),
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      winston.format.errors({ stack: true }),
      winston.format.printf(({ timestamp, level, message, ...meta }) => {
        const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
        return `${timestamp} [${level}]: ${message} ${metaStr}`;
      })
    );

export const logger = winston.createLogger({
  level: config.logging.level,
  format: logFormat,
  defaultMeta: { service: 'ecommerce-api' },
  transports: [
    new winston.transports.Console(),
  ],
});

// Add file transports in production
if (config.app.isProduction) {
  logger.add(new winston.transports.File({
    filename: 'logs/error.log',
    level: 'error',
    maxsize: 5242880, // 5MB
    maxFiles: 5,
  }));
  logger.add(new winston.transports.File({
    filename: 'logs/combined.log',
    maxsize: 5242880,
    maxFiles: 5,
  }));
}

// ============================================
// Database Health Check
// ============================================

export async function checkDatabaseHealth(): Promise<{ healthy: boolean; latency?: number; error?: string }> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true, latency: Date.now() - start };
  } catch {
    return { healthy: false, error: 'Database unavailable' };
  }
}

// ============================================
// Redis Health Check
// ============================================

export async function checkRedisHealth(): Promise<{ healthy: boolean; latency?: number; error?: string }> {
  const start = Date.now();
  try {
    const client = new (require('ioredis'))(config.redis.url, { lazyConnect: true });
    await client.ping();
    await client.quit();
    return { healthy: true, latency: Date.now() - start };
  } catch {
    return { healthy: false, error: 'Redis unavailable' };
  }
}

// ============================================
// Cache Helpers
// ============================================

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await redis.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.warn('Cache get failed', { errorType: error instanceof Error ? error.name : 'UnknownError' });
      return null;
    }
  },

  async set(key: string, value: unknown, ttlSeconds: number = 3600): Promise<void> {
    try {
      await redis.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
      logger.warn('Cache set failed', { errorType: error instanceof Error ? error.name : 'UnknownError' });
    }
  },

  async del(key: string): Promise<void> {
    try {
      await redis.del(key);
    } catch (error) {
      logger.warn('Cache delete failed', { errorType: error instanceof Error ? error.name : 'UnknownError' });
    }
  },

  async delPattern(pattern: string): Promise<void> {
    try {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (error) {
      logger.warn('Cache delete pattern failed', { errorType: error instanceof Error ? error.name : 'UnknownError' });
    }
  },

  async exists(key: string): Promise<boolean> {
    try {
      return (await redis.exists(key)) === 1;
    } catch {
      return false;
    }
  },

  // Rate limiting helpers
  async incrementRateLimit(key: string, windowMs: number): Promise<{ count: number; ttl: number }> {
    const redisKey = `ratelimit:${key}`;
    const ttlSeconds = Math.ceil(windowMs / 1000);

    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.expire(redisKey, ttlSeconds);
    }
    let ttl = await redis.ttl(redisKey);
    if (ttl < 0) {
      // Recover a counter left behind without an expiry after an interrupted first write.
      await redis.expire(redisKey, ttlSeconds);
      ttl = await redis.ttl(redisKey);
    }

    return { count, ttl: ttl > 0 ? ttl : ttlSeconds };
  },
};

// ============================================
// Session Store (Redis-backed)
// ============================================

export const sessionStore = {
  async get(sessionId: string): Promise<Record<string, unknown> | null> {
    return cache.get(`session:${sessionId}`);
  },

  async set(sessionId: string, data: Record<string, unknown>, ttlSeconds: number = 604800): Promise<void> { // 7 days
    return cache.set(`session:${sessionId}`, data, ttlSeconds);
  },

  async destroy(sessionId: string): Promise<void> {
    return cache.del(`session:${sessionId}`);
  },

  async touch(sessionId: string, ttlSeconds: number = 604800): Promise<void> {
    const data = await this.get(sessionId);
    if (data) {
      await this.set(sessionId, data, ttlSeconds);
    }
  },
};

// ============================================
// Idempotency Store
// ============================================

export const idempotencyStore = {
  async check(key: string): Promise<{ exists: boolean; response?: unknown }> {
    const data = await cache.get(`idempotency:${key}`);
    if (data && typeof data === 'object' && data !== null && 'response' in data) {
      return { exists: !!data, response: (data as Record<string, unknown>).response };
    }
    return { exists: !!data, response: undefined };
  },

  async save(key: string, response: unknown, ttlSeconds: number = 86400): Promise<void> { // 24 hours
    return cache.set(`idempotency:${key}`, { response, savedAt: new Date().toISOString() }, ttlSeconds);
  },
};

// ============================================
// Event Emitter (for domain events)
// ============================================

type EventHandler = (data: unknown) => Promise<void> | void;

class EventEmitter {
  private handlers: Map<string, EventHandler[]> = new Map();

  on(event: string, handler: EventHandler): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, []);
    }
    this.handlers.get(event)!.push(handler);
  }

  off(event: string, handler: EventHandler): void {
    const handlers = this.handlers.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index !== -1) {
        handlers.splice(index, 1);
      }
    }
  }

  async emit(event: string, data: unknown): Promise<void> {
    const handlers = this.handlers.get(event) || [];
    const promises = handlers.map((handler) => {
      const result = handler(data);
      if (result instanceof Promise) {
        return result.catch((err: Error) => {
          logger.error(`Event handler error for ${event}`, { errorType: err.name || 'UnknownError' });
        });
      }
      return Promise.resolve();
    });
    await Promise.all(promises);
  }
}

export const eventEmitter = new EventEmitter();

// Domain events
export const EVENTS = {
  USER_REGISTERED: 'user:registered',
  USER_VERIFIED: 'user:verified',
  USER_LOGIN: 'user:login',
  USER_LOGOUT: 'user:logout',
  PASSWORD_CHANGED: 'user:password_changed',
  PASSWORD_RESET: 'user:password_reset',
  ORDER_CREATED: 'order:created',
  ORDER_CONFIRMED: 'order:confirmed',
  ORDER_SHIPPED: 'order:shipped',
  ORDER_DELIVERED: 'order:delivered',
  ORDER_CANCELLED: 'order:cancelled',
  ORDER_REFUNDED: 'order:refunded',
  PAYMENT_SUCCESS: 'payment:success',
  PAYMENT_FAILED: 'payment:failed',
  INVENTORY_RESERVED: 'inventory:reserved',
  INVENTORY_RELEASED: 'inventory:released',
  INVENTORY_LOW_STOCK: 'inventory:low_stock',
  PRODUCT_CREATED: 'product:created',
  PRODUCT_UPDATED: 'product:updated',
  PRODUCT_DELETED: 'product:deleted',
  COUPON_APPLICED: 'coupon:applied',
  REVIEW_CREATED: 'review:created',
  WISHLIST_ADDED: 'wishlist:added',
  WISHLIST_REMOVED: 'wishlist:removed',
} as const;

// ============================================
// Graceful Shutdown
// ============================================

export async function gracefulShutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, starting graceful shutdown...`);

  try {
    await Promise.all([
      disconnectPrisma(),
      disconnectRedis(),
    ]);
    logger.info('Graceful shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown', { errorType: error instanceof Error ? error.name : 'UnknownError' });
    process.exit(1);
  }
}

