// Request Logging Middleware

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@ecommerce/infrastructure';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      requestId: string;
      startTime: number;
    }
  }
}

function getSafeRequestId(req: Request): string {
  const suppliedRequestId = req.headers['x-request-id'];
  return typeof suppliedRequestId === 'string' && /^[A-Za-z0-9._-]{1,64}$/.test(suppliedRequestId)
    ? suppliedRequestId
    : uuidv4();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  // Preserve caller-provided IDs only when they are short and log-safe.
  req.requestId = getSafeRequestId(req);
  req.startTime = Date.now();

  // Set response headers
  res.setHeader('X-Request-ID', req.requestId);

  // Log incoming request
  const { method } = req;

  logger.http('Incoming request', {
    requestId: req.requestId,
    method,
    path: req.path,
  });

  // Capture response
  const originalSend = res.send;
  res.send = function (body?: unknown): Response {
    const duration = Date.now() - req.startTime;
    const statusCode = res.statusCode;

    // Log response
    logger.http('Outgoing response', {
      requestId: req.requestId,
      method,
      path: req.path,
      statusCode,
      duration: `${duration}ms`,
      contentLength: res.getHeader('content-length'),
    });

    // Call original send
    return originalSend.call(this, body);
  };

  next();
}

// Request ID middleware (alternative standalone)
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  req.requestId = getSafeRequestId(req);
  res.setHeader('X-Request-ID', req.requestId);
  next();
}
