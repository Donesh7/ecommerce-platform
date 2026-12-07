import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { csrfProtection, getOrCreateCsrfToken } from '../../src/middleware/auth';

const anonymousAuthRoutes = [
  '/api/v1/auth/register',
  '/api/v1/auth/login',
  '/api/v1/auth/google',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
] as const;

function runCsrfMiddleware(path: string, cookies: Record<string, string> = {}, csrfHeader?: string) {
  const req = {
    method: 'POST',
    path,
    cookies,
    headers: csrfHeader ? { 'x-csrf-token': csrfHeader } : {},
    requestId: 'csrf-unit-test',
  } as unknown as Request;
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;
  const next = vi.fn() as NextFunction;

  csrfProtection(req, res, next);
  return { res, next };
}

describe('CSRF protection for anonymous authentication', () => {
  it.each(anonymousAuthRoutes)('rejects an anonymous POST to %s without a CSRF token', (path) => {
    const { res, next } = runCsrfMiddleware(path);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'CSRF_TOKEN_INVALID' }),
    }));
    expect(next).not.toHaveBeenCalled();
  });

  it('allows a registration request with a matching CSRF cookie and header', () => {
    const { res, next } = runCsrfMiddleware('/api/v1/auth/register', { csrf_token: 'test-csrf-token' }, 'test-csrf-token');
    expect(res.status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });

  it('reuses a valid token so multiple tabs share the same CSRF cookie', () => {
    const existingToken = 'a'.repeat(64);
    expect(getOrCreateCsrfToken(existingToken)).toBe(existingToken);
  });

  it('replaces malformed cookie values with a fresh CSRF token', () => {
    const token = getOrCreateCsrfToken('malformed');
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(token).not.toBe('malformed');
  });
});
