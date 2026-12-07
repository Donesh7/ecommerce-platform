// Error Handling Middleware

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { logger } from '@ecommerce/infrastructure';
import {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
} from '@ecommerce/shared-types';

// ============================================
// Custom Error Classes (re-exported for convenience)
// ============================================

export { AppError, ValidationError, AuthenticationError, AuthorizationError, NotFoundError, ConflictError, RateLimitError };

function isZodError(err: unknown): err is ZodError {
  return err instanceof ZodError || (
    typeof err === 'object' && err !== null &&
    (err as { name?: unknown }).name === 'ZodError' &&
    Array.isArray((err as { issues?: unknown }).issues)
  );
}

// ============================================
// Error Handler
// ============================================

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  void _next;
  // Generate request ID for tracking
  const requestId = req.requestId || (res as any).locals?.requestId || 'unknown';
  const isProduction = process.env.NODE_ENV === 'production';

  // Keep untrusted error text and stack traces out of production logs.
  logger.error('Request error', {
    requestId,
    error: isProduction ? 'Request failed' : err.message,
    ...(!isProduction && err.stack ? { stack: err.stack } : {}),
    name: err.name,
    ...(err instanceof AppError ? { code: err.code, statusCode: err.statusCode } : {}),
  });

  // Handle known error types
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Handle Zod validation errors
  if (isZodError(err)) {
    const details = err.issues.map(e => ({
      field: e.path.join('.'),
      message: e.message,
      code: e.code,
    }));

    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Handle Prisma errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    handlePrismaError(err, res, requestId, isProduction);
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    logger.error('Prisma rejected request data', {
      requestId,
      error: isProduction ? 'Prisma rejected request data' : err.message,
    });
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: process.env.NODE_ENV === 'development' ? err.message : 'The order data could not be saved. Please review your cart and try again.',
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Map known body-parser failures to client errors instead of reporting them
  // as internal server failures. Do not trust arbitrary error status values.
  const parserErrorType = (err as Error & { type?: string }).type;
  const parserErrors: Record<string, { status: number; code: string; message: string }> = {
    'entity.too.large': { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the allowed size' },
    'encoding.unsupported': { status: 415, code: 'UNSUPPORTED_CONTENT_ENCODING', message: 'Request content encoding is not supported' },
    'charset.unsupported': { status: 415, code: 'UNSUPPORTED_CHARSET', message: 'Request character set is not supported' },
    'request.aborted': { status: 400, code: 'REQUEST_ABORTED', message: 'Request body was not fully received' },
    'request.size.invalid': { status: 400, code: 'INVALID_CONTENT_LENGTH', message: 'Request content length is invalid' },
  };
  const parserFailure = parserErrorType ? parserErrors[parserErrorType] : undefined;
  if (parserFailure) {
    res.status(parserFailure.status).json({
      success: false,
      error: { code: parserFailure.code, message: parserFailure.message },
      meta: { timestamp: new Date().toISOString(), requestId },
    });
    return;
  }

  // Handle JWT errors
  if (err instanceof TokenExpiredError) {
    res.status(401).json({
      success: false,
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Token has expired',
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  if (err instanceof JsonWebTokenError) {
    res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: 'Invalid or malformed token',
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Handle syntax errors (malformed JSON)
  if (err instanceof SyntaxError && 'status' in err && (err as any).status === 400 && 'body' in err) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Invalid JSON in request body',
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Handle multer errors (file upload)
  if (err.name === 'MulterError') {
    const multerErr = err as any;
    let message = 'File upload error';
    let code = 'UPLOAD_ERROR';

    switch (multerErr.code) {
      case 'LIMIT_FILE_SIZE':
        message = 'File size exceeds limit';
        code = 'FILE_TOO_LARGE';
        break;
      case 'LIMIT_FILE_COUNT':
        message = 'Too many files';
        code = 'TOO_MANY_FILES';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        message = 'Unexpected file field';
        code = 'UNEXPECTED_FILE';
        break;
    }

    res.status(400).json({
      success: false,
      error: {
        code,
        message,
      },
      meta: {
        timestamp: new Date().toISOString(),
        requestId,
      },
    });
    return;
  }

  // Unknown error - don't leak details in production
  const isDevelopment = process.env.NODE_ENV === 'development';

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isDevelopment ? err.message : 'An unexpected error occurred',
      details: isDevelopment ? { stack: err.stack } : undefined,
    },
    meta: {
      timestamp: new Date().toISOString(),
      requestId,
    },
  });
}

// ============================================
// Prisma Error Handler
// ============================================

function handlePrismaError(
  err: Prisma.PrismaClientKnownRequestError,
  res: Response,
  requestId: string,
  isProduction: boolean,
): void {
  switch (err.code) {
    case 'P2002': {
      // Unique constraint violation
      const target = (err.meta?.target as string[]) || [];
      const field = target.join(', ');
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: `${field} already exists`,
          details: { field },
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId,
        },
      });
      break;
    }
    case 'P2003': {
      // Foreign key constraint violation
      const field = (err.meta?.field_name as string) || 'unknown';
      res.status(400).json({
        success: false,
        error: {
          code: 'FOREIGN_KEY_VIOLATION',
          message: `Invalid reference: ${field}`,
          details: { field },
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId,
        },
      });
      break;
    }
    case 'P2025': {
      // Record not found
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Record not found',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId,
        },
      });
      break;
    }
    case 'P2034': {
      // Transaction failed due to conflict
      res.status(409).json({
        success: false,
        error: {
          code: 'TRANSACTION_CONFLICT',
          message: 'Transaction failed due to concurrent modification',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId,
        },
      });
      break;
    }
    default: {
      logger.error('Unhandled Prisma error', {
        code: err.code,
        ...(!isProduction ? { meta: err.meta } : {}),
      });
      res.status(500).json({
        success: false,
        error: {
          code: 'DATABASE_ERROR',
          message: 'A database error occurred',
        },
        meta: {
          timestamp: new Date().toISOString(),
          requestId,
        },
      });
    }
  }
}

// ============================================
// Not Found Handler
// ============================================

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found',
    },
    meta: {
      timestamp: new Date().toISOString(),
      requestId: req.requestId || (res as any).locals?.requestId || 'unknown',
    },
  });
}

// ============================================
// Async Handler Wrapper
// ============================================

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | void
): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
