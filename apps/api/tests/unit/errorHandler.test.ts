import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { TokenExpiredError } from 'jsonwebtoken';
import { logger } from '@ecommerce/infrastructure';
import { errorHandler } from '../../src/middleware/errorHandler';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('production error handling', () => {
  it('uses request correlation IDs and omits raw error text and stack traces from logs', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const errorLog = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    const req = { requestId: 'request-safe-123' } as Request;
    const res = {
      locals: {},
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    errorHandler(new Error('private database value'), req, res, vi.fn() as NextFunction);

    expect(errorLog).toHaveBeenCalledWith('Request error', expect.objectContaining({
      requestId: 'request-safe-123',
      error: 'Request failed',
    }));
    const loggedMetadata = errorLog.mock.calls[0][1] as Record<string, unknown>;
    expect(loggedMetadata).not.toHaveProperty('stack');
    expect(JSON.stringify(loggedMetadata)).not.toContain('private database value');
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ message: 'An unexpected error occurred' }),
    }));
  });

  it('omits Prisma metadata from production logs', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const errorLog = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    const req = { requestId: 'request-safe-456' } as Request;
    const res = {
      locals: {},
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;
    const prismaError = new Prisma.PrismaClientKnownRequestError('Sensitive query detail', {
      code: 'P9999',
      clientVersion: '5.22.0',
      meta: { detail: 'private database value' },
    });

    errorHandler(prismaError, req, res, vi.fn() as NextFunction);

    const prismaLog = errorLog.mock.calls.find(([message]) => message === 'Unhandled Prisma error');
    expect(prismaLog?.[1]).toEqual({ code: 'P9999' });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain('private database value');
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('returns 413 for oversized request bodies', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const req = { requestId: 'request-size-789' } as Request;
    const res = {
      locals: {},
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;
    const error = Object.assign(new Error('internal parser detail'), { type: 'entity.too.large' });

    errorHandler(error, req, res, vi.fn() as NextFunction);

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'PAYLOAD_TOO_LARGE' }),
    }));
  });

  it('maps expired JWT errors to the dedicated token-expired code', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const req = { requestId: 'request-jwt-123' } as Request;
    const res = {
      locals: {},
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    errorHandler(new TokenExpiredError('jwt expired', new Date()), req, res, vi.fn() as NextFunction);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'TOKEN_EXPIRED' }),
    }));
  });
});
