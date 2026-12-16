// E-Commerce Platform API Entry Point

import 'dotenv/config';
import express from 'express';
import { resolve } from 'node:path';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { config } from '@ecommerce/config';
import { cache, logger, prisma, redis, gracefulShutdown } from '@ecommerce/infrastructure';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { csrfProtection } from './middleware/auth';
import { apiRoutes } from './routes';
import { registerNotificationHandlers } from './modules/users/notification.service';

type ApiProcess = NodeJS.Process & {
  __ecommerceApiShutdownHandlers?: {
    sigterm: () => void;
    sigint: () => void;
  };
};

registerNotificationHandlers();

// Initialize Express app
const app = express();

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1);

// ============================================
// Security Middleware
// ============================================

app.use(helmet({
  contentSecurityPolicy: config.app.isDevelopment ? false : undefined,
  crossOriginEmbedderPolicy: false,
  hsts: config.app.isProduction ? {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  } : false,
}));

app.use(cors({
  origin: config.cors.origin,
  credentials: config.cors.credentials,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-ID', 'X-Idempotency-Key', 'X-Session-Id'],
  exposedHeaders: ['X-Request-ID'],
  maxAge: 86400, // 24 hours
}));

// Apply request limits before parsing potentially large or sensitive bodies.
// The limiter only uses the request IP/path, so it does not depend on parsers.
// Vite dev reloads can generate many local catalog/bootstrap requests while
// developing. Keep production's global default, but avoid locking out local
// UI work during ordinary development.
const globalRequestLimit = config.app.isDevelopment
  ? Math.max(config.rateLimit.maxRequests, 1000)
  : config.rateLimit.maxRequests;
const globalRateLimit = redisRateLimit('global', globalRequestLimit, config.rateLimit.windowMs);
app.use(globalRateLimit);

// Keep authentication endpoints under a stricter limit before parsing as well.
const authRateLimit = redisRateLimit('auth', config.rateLimit.authMax, 15 * 60 * 1000);
app.use('/api/v1/auth', authRateLimit);
const chatRateLimit = redisRateLimit('chat', 20, 15 * 60 * 1000);
app.use('/api/v1/chat', chatRateLimit);
const imageUploadRateLimit = redisRateLimit('image-upload', 10, 60 * 1000);
app.use('/api/v1/images/upload', imageUploadRateLimit);

// ============================================
// Body Parsing & Compression
// ============================================

app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(csrfProtection);

app.use('/uploads', express.static(resolve(config.upload.uploadDir), {
  dotfiles: 'deny',
  index: false,
  immutable: true,
  maxAge: '1d',
  fallthrough: true,
  setHeaders: (response) => response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
}));

// ============================================
// Rate Limiting
// ============================================

function redisRateLimit(prefix: string, maxRequests: number, windowMs: number) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (config.app.isTest || req.path.startsWith('/health')) return next();
    const isAuthRoute = req.originalUrl.split('?')[0].startsWith('/api/v1/auth/');
    // Auth routes already have their own per-endpoint limiter below. Do not
    // make browser bootstrap requests consume the unrelated global API quota.
    if (prefix === 'global' && isAuthRoute) return next();
    try {
      // Auth traffic has different retry patterns per endpoint. Keep session
      // bootstrap (/me, /refresh, /csrf-token) and interactive login attempts
      // from consuming the same IP bucket so background calls cannot lock out
      // an untouched login form. Each auth endpoint still retains its limit.
      const endpointScope = prefix === 'auth' ? `:${req.method}:${req.path}` : '';
      const { count, ttl } = await cache.incrementRateLimit(`${prefix}:${req.ip || 'unknown'}${endpointScope}`, windowMs);
      const authBootstrapEndpoint = prefix === 'auth' && [
        'GET:/me',
        'GET:/status',
        'GET:/csrf-token',
        'POST:/refresh',
      ].includes(`${req.method}:${req.path}`);
      const endpointMaxRequests = authBootstrapEndpoint ? Math.max(maxRequests, 120) : maxRequests;
      res.setHeader('RateLimit-Limit', String(endpointMaxRequests));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, endpointMaxRequests - count)));
      res.setHeader('RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + ttl));
      if (count > endpointMaxRequests) {
        res.setHeader('Retry-After', String(ttl));
        res.status(429).json({
          success: false,
          error: {
            code: prefix === 'global' ? 'RATE_LIMIT_EXCEEDED' : 'AUTH_RATE_LIMIT_EXCEEDED',
            message: 'Too many requests, please try again later',
          },
        });
        return;
      }
    } catch (error) {
      logger.error('Redis rate limit unavailable; rejecting request', {
        prefix,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      res.status(503).json({
        success: false,
        error: {
          code: 'RATE_LIMITER_UNAVAILABLE',
          message: 'Request protection is temporarily unavailable. Please retry shortly.',
        },
      });
      return;
    }
    next();
  };
}

// ============================================
// Request Logging
// ============================================

app.use(requestLogger);

// ============================================
// Health Check Endpoints
// ============================================

app.get('/health', async (_req, res) => {
  const [dbHealth, redisHealth] = await Promise.all([
    (async () => {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return { healthy: true };
      } catch {
        return { healthy: false };
      }
    })(),
    (async () => {
      try {
        await redis.ping();
        return { healthy: true };
      } catch {
        return { healthy: false };
      }
    })(),
  ]);

  const healthy = dbHealth.healthy && redisHealth.healthy;

  res.status(healthy ? 200 : 503).json({
    success: healthy,
    status: healthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    services: {
      database: dbHealth,
      redis: redisHealth,
    },
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

app.get('/health/ready', async (_req, res) => {
  const checks = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);
  const ready = checks.every(check => check.status === 'fulfilled');
  res.status(ready ? 200 : 503).json({ success: ready, ready });
});

app.get('/health/live', (_req, res) => {
  // Liveness check for Kubernetes
  res.json({ success: true, alive: true });
});

// ============================================
// API Routes
// ============================================

// Mount API routes
app.use('/api/v1', apiRoutes);

// ============================================
// Error Handling
// ============================================

app.use(notFoundHandler);
app.use(errorHandler);

// ============================================
// Server Startup
// ============================================

async function startServer(): Promise<void> {
  try {
    // Connect to Redis
    await redis.connect();
    logger.info('Redis connected');

    // Test database connection
    await prisma.$queryRaw`SELECT 1`;
    logger.info('Database connected');

    // Start HTTP server
    const server = app.listen(config.app.port, '0.0.0.0', () => {
      logger.info(`🚀 Server running on http://localhost:${config.app.port}`);
      logger.info(`🧭 API route index at http://localhost:${config.app.port}/api/v1`);
      logger.info(`🏥 Health check at http://localhost:${config.app.port}/health`);
      logger.info(`Environment: ${config.app.env}`);
    });

    // Replace handlers from a previous tsx watch reload so one signal only
    // closes the current server and database connections once.
    const apiProcess = process as ApiProcess;
    if (apiProcess.__ecommerceApiShutdownHandlers) {
      process.off('SIGTERM', apiProcess.__ecommerceApiShutdownHandlers.sigterm);
      process.off('SIGINT', apiProcess.__ecommerceApiShutdownHandlers.sigint);
    }
    let isShuttingDown = false;
    const shutdown = (signal: string) => {
      if (isShuttingDown) return;
      isShuttingDown = true;
      logger.info(`${signal} received, shutting down gracefully...`);
      server.close(async () => {
        await gracefulShutdown(signal);
      });
    };
    const handlers = {
      sigterm: () => shutdown('SIGTERM'),
      sigint: () => shutdown('SIGINT'),
    };
    apiProcess.__ecommerceApiShutdownHandlers = handlers;
    process.on('SIGTERM', handlers.sigterm);
    process.on('SIGINT', handlers.sigint);

  } catch (error) {
    logger.error('Failed to start server', { errorType: error instanceof Error ? error.name : 'UnknownError' });
    process.exit(1);
  }
}

// Integration tests import the app without binding a port. The isolated Playwright
// server opts in explicitly so it can keep test-mode middleware and rate limits.
if (process.env.NODE_ENV !== 'test' || process.env.START_API_SERVER === 'true') {
  startServer();
}

export { app };
