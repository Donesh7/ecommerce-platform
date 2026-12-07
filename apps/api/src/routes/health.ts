// Health Check Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { prisma, redis } from '@ecommerce/infrastructure';

export const healthRoutes = Router();

// Basic health check
healthRoutes.get('/health', asyncHandler(async (_req, res) => {
  const start = Date.now();
  const [dbHealth, redisHealth] = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);

  const latency = Date.now() - start;
  const healthy = dbHealth.status === 'fulfilled' && redisHealth.status === 'fulfilled';

  res.status(healthy ? 200 : 503).json({
    success: healthy,
    status: healthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    latency: `${latency}ms`,
    services: {
      database: {
        status: dbHealth.status === 'fulfilled' ? 'healthy' : 'unhealthy',
      },
      redis: {
        status: redisHealth.status === 'fulfilled' ? 'healthy' : 'unhealthy',
      },
    },
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
}));

// Readiness probe (for Kubernetes)
healthRoutes.get('/health/ready', asyncHandler(async (_req, res) => {
  const checks = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);
  const ready = checks.every(check => check.status === 'fulfilled');
  res.status(ready ? 200 : 503).json({ success: ready, ready });
}));

// Liveness probe (for Kubernetes)
healthRoutes.get('/health/live', (_req, res) => {
  res.json({ success: true, alive: true });
});
