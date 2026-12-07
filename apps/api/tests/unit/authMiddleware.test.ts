import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

vi.mock('@ecommerce/infrastructure', () => ({
  cache: { incrementRateLimit: vi.fn() },
  logger: { error: vi.fn(), warn: vi.fn() },
  prisma: {
    session: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    role: { findUnique: vi.fn() },
  },
}));

vi.mock('@ecommerce/config', () => ({
  config: {
    auth: { jwtSecret: 'unit-test-jwt-secret-with-enough-entropy' },
    rateLimit: { userMax: 300, userWindowMs: 60_000 },
  },
}));

import { prisma } from '@ecommerce/infrastructure';
import { authMiddleware, optionalAuthMiddleware } from '../../src/middleware/auth';

const sessionFindUnique = vi.mocked(prisma.session.findUnique);

function requestFor(authorization?: string, cookieToken?: string): Request {
  return {
    headers: authorization === undefined ? {} : { authorization },
    cookies: cookieToken ? { access_token: cookieToken } : {},
  } as unknown as Request;
}

function responseMock(): Response {
  return {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;
}

describe('access-token header parsing', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    'Basic abc.def.ghi',
    'Bearer',
    'Bearer abc.def.ghi extra',
  ])('rejects malformed or unsupported authorization header %s before database access', async (authorization) => {
    const next = vi.fn() as unknown as NextFunction;

    await authMiddleware(requestFor(authorization), responseMock(), next);

    expect(sessionFindUnique).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Access token required' }));
  });

  it('accepts the bearer scheme case-insensitively and trims its separator', async () => {
    const request = requestFor('bearer valid-shaped-but-invalid-token');
    const next = vi.fn() as unknown as NextFunction;

    await authMiddleware(request, responseMock(), next);

    expect(sessionFindUnique).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Invalid access token' }));
  });

  it.each(['Bearer  valid-shaped-but-invalid-token', 'bearer\tvalid-shaped-but-invalid-token'])(
    'accepts valid HTTP whitespace between scheme and token: %s',
    async (authorization) => {
      const next = vi.fn() as unknown as NextFunction;

      await authMiddleware(requestFor(authorization), responseMock(), next);

      expect(sessionFindUnique).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ message: 'Invalid access token' }));
    },
  );

  it('prefers a non-empty HTTP-only cookie over an invalid authorization header', async () => {
    const request = requestFor('Basic ignored', 'cookie-token');
    const next = vi.fn() as unknown as NextFunction;

    await optionalAuthMiddleware(request, responseMock(), next);

    expect(sessionFindUnique).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });
});
