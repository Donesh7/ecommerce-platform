import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('@ecommerce/infrastructure', () => ({
  cache: { incrementRateLimit: vi.fn() },
  logger: { error: vi.fn() },
  prisma: {},
}));

import { cache, logger } from '@ecommerce/infrastructure';
import { userRateLimit } from '../../src/middleware/auth';

const incrementRateLimit = vi.mocked(cache.incrementRateLimit);
const logError = vi.mocked(logger.error);

function requestFor(userId?: string): Request {
  return {
    user: userId ? { id: userId, email: `${userId}@example.com`, role: 'CUSTOMER', sessionId: 'session-1' } : undefined,
  } as unknown as Request;
}

function responseMock() {
  const response = {
    setHeader: vi.fn(),
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response & { status: ReturnType<typeof vi.fn> };
  response.status.mockReturnValue(response);
  return response;
}

describe('Redis-backed user rate limit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows requests below the user limit and uses the shared account key', async () => {
    incrementRateLimit.mockResolvedValue({ count: 1, ttl: 30 });
    const req = requestFor('customer-1');
    const res = responseMock();
    const next = vi.fn();

    await userRateLimit(2, 30_000)(req, res, next);

    expect(incrementRateLimit).toHaveBeenCalledWith('user:customer-1', 30_000);
    expect(res.setHeader).toHaveBeenCalledWith('X-User-RateLimit-Remaining', '1');
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rejects requests above the user limit with a retry interval', async () => {
    incrementRateLimit.mockResolvedValue({ count: 3, ttl: 12 });
    const res = responseMock();
    const next = vi.fn();

    await userRateLimit(2, 30_000)(requestFor('customer-1'), res, next);

    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '12');
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'USER_RATE_LIMIT_EXCEEDED' }),
    }));
    expect(next).not.toHaveBeenCalled();
  });

  it('fails closed when Redis cannot check an authenticated account', async () => {
    incrementRateLimit.mockRejectedValue(new Error('Redis unavailable'));
    const res = responseMock();
    const next = vi.fn();

    await userRateLimit(2, 30_000)(requestFor('customer-1'), res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'RATE_LIMITER_UNAVAILABLE' }),
    }));
    expect(logError).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });

  it('does not apply an account bucket to an unauthenticated request', async () => {
    const res = responseMock();
    const next = vi.fn();

    await userRateLimit(2, 30_000)(requestFor(), res, next);

    expect(incrementRateLimit).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });
});
