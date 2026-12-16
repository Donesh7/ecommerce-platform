// Authentication & Authorization Middleware

import { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { cache, prisma } from '@ecommerce/infrastructure';
import { config } from '@ecommerce/config';
import { logger } from '@ecommerce/infrastructure';
import { AuthenticationError, AuthorizationError } from '@ecommerce/shared-types';
import { UserRole } from '@ecommerce/shared-types';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        sessionId: string;
      };
      session?: {
        id: string;
        userId: string;
      };
      idempotencyKey?: string;
    }
  }
}

// ============================================
// JWT Token Verification
// ============================================

interface JWTPayload {
  sub: string;
  email: string;
  role: UserRole;
  sessionId: string;
  tokenVersion: number;
  iat: number;
  exp: number;
}

function getAccessToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.access_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken;

  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string') return undefined;
  const match = /^Bearer[ \t]+([^ \t]+)$/i.exec(authorization);
  return match?.[1];
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Get access token from cookie or Authorization header
    const accessToken = getAccessToken(req);

    if (!accessToken) {
      throw new AuthenticationError('Access token required');
    }

    // Verify JWT
    let payload: JWTPayload;
    try {
      payload = jwt.verify(accessToken, config.auth.jwtSecret, {
        algorithms: ['HS256'],
        issuer: 'ecommerce-api',
        audience: 'ecommerce-client',
      }) as JWTPayload;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        throw new AuthenticationError('Access token expired');
      }
      throw new AuthenticationError('Invalid access token');
    }

    // Verify session exists and is valid
    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: { id: true, userId: true, expiresAt: true },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new AuthenticationError('Session expired or invalid');
    }

    // Verify user exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, status: true, tokenVersion: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new AuthenticationError('User not found or inactive');
    }

    // Verify token version matches (for refresh token rotation)
    if (user.tokenVersion !== payload.tokenVersion) {
      throw new AuthenticationError('Token revoked');
    }

    // Attach user and session to request
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role as UserRole,
      sessionId: session.id,
    };

    req.session = {
      id: session.id,
      userId: session.userId,
    };

    if (await enforceUserRateLimit(req, res)) return;

    next();
  } catch (error) {
    next(error);
  }
}

// ============================================
// Optional Auth Middleware (doesn't throw if no token)
// ============================================

export async function optionalAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const accessToken = getAccessToken(req);

    if (!accessToken) {
      return next();
    }

    let payload: JWTPayload;
    try {
      payload = jwt.verify(accessToken, config.auth.jwtSecret, {
        algorithms: ['HS256'],
        issuer: 'ecommerce-api',
        audience: 'ecommerce-client',
      }) as JWTPayload;
    } catch {
      return next(); // Invalid token, treat as unauthenticated
    }

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: { id: true, userId: true, expiresAt: true },
    });

    if (!session || session.expiresAt < new Date()) {
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, status: true, tokenVersion: true },
    });

    if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tokenVersion) {
      return next();
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role as UserRole,
      sessionId: session.id,
    };

    if (await enforceUserRateLimit(req, res)) return;

    next();
  } catch {
    next();
  }
}

// ============================================
// Role-Based Access Control
// ============================================

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AuthenticationError('Authentication required');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AuthorizationError(`Required role: ${allowedRoles.join(' or ')}`);
    }

    next();
  };
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  requireRole(UserRole.ADMIN, UserRole.SUPER_ADMIN)(req, _res, next);
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction): void {
  requireRole(UserRole.SUPER_ADMIN)(req, _res, next);
}

// ============================================
// Permission-Based Access Control
// ============================================

export function requirePermission(permission: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AuthenticationError('Authentication required');
      if (req.user.role === UserRole.SUPER_ADMIN) return next();

      const role = await prisma.role.findUnique({
        where: { name: req.user.role },
        include: { permissions: { include: { permission: { select: { name: true } } } } },
      });
      const allowed = role?.permissions.some((entry) => entry.permission.name === permission) ?? false;
      if (!allowed) throw new AuthorizationError(`Required permission: ${permission}`);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireAnyPermission(...permissions: string[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AuthenticationError('Authentication required');
      if (req.user.role === UserRole.SUPER_ADMIN) return next();
      if (permissions.length === 0) throw new AuthorizationError('No permissions were configured for this route');

      const role = await prisma.role.findUnique({
        where: { name: req.user.role },
        include: { permissions: { include: { permission: { select: { name: true } } } } },
      });
      const assigned = new Set(role?.permissions.map((entry) => entry.permission.name) ?? []);
      if (!permissions.some((permission) => assigned.has(permission))) {
        throw new AuthorizationError(`Required one of these permissions: ${permissions.join(', ')}`);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

// ============================================
// Resource Ownership Check
// ============================================

export function requireOwnership(getResourceUserId: (req: Request) => Promise<string> | string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      throw new AuthenticationError('Authentication required');
    }

    // Super admin and admin can access all
    if ([UserRole.SUPER_ADMIN, UserRole.ADMIN].includes(req.user.role)) {
      return next();
    }

    const resourceUserId = await getResourceUserId(req);

    if (resourceUserId !== req.user.id) {
      throw new AuthorizationError('Access denied: resource belongs to another user');
    }

    next();
  };
}

// ============================================
// CSRF Protection Middleware
// ============================================

const anonymousAuthRoutes = new Set([
  '/api/v1/auth/register',
  '/api/v1/auth/login',
  '/api/v1/auth/google',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/resend-verification',
]);

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  // Skip CSRF for safe methods
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Login and registration also need a token even before auth cookies exist:
  // login CSRF can bind a victim's browser to an attacker's account, while
  // registration CSRF can let an attacker claim someone else's email.
  const requiresCsrf = Boolean(req.cookies?.access_token || req.cookies?.refresh_token) ||
    (req.method === 'POST' && anonymousAuthRoutes.has(req.path));

  // Other bearer-token calls cannot be triggered by a cross-site HTML form
  // and do not use ambient auth.
  if (!requiresCsrf) {
    return next();
  }

  const csrfToken = req.headers['x-csrf-token'] as string;
  const sessionCsrfToken = req.cookies?.csrf_token;

  if (!csrfToken || csrfToken !== sessionCsrfToken) {
    logger.warn('CSRF token mismatch', {
      requestId: req.requestId,
      provided: csrfToken ? 'present' : 'missing',
      expected: sessionCsrfToken ? 'present' : 'missing',
    });
    res.status(403).json({
      success: false,
      error: {
        code: 'CSRF_TOKEN_INVALID',
        message: 'Invalid CSRF token',
      },
    });
    return;
  }

  next();
}

// ============================================
// Generate CSRF Token
// ============================================

export function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

export function getOrCreateCsrfToken(existingToken?: string): string {
  return existingToken && /^[a-f0-9]{64}$/.test(existingToken)
    ? existingToken
    : generateCsrfToken();
}

// ============================================
// Rate Limit by User
// ============================================

export async function enforceUserRateLimit(
  req: Request,
  res: Response,
  maxRequests: number = config.rateLimit.userMax,
  windowMs: number = config.rateLimit.userWindowMs,
): Promise<boolean> {
  if (!req.user) return false;

  try {
    const { count, ttl } = await cache.incrementRateLimit(`user:${req.user.id}`, windowMs);
    const resetAt = Math.ceil(Date.now() / 1000) + ttl;
    res.setHeader('X-User-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-User-RateLimit-Remaining', String(Math.max(0, maxRequests - count)));
    res.setHeader('X-User-RateLimit-Reset', String(resetAt));

    if (count <= maxRequests) return false;

    res.setHeader('Retry-After', String(ttl));
    res.status(429).json({
      success: false,
      error: {
        code: 'USER_RATE_LIMIT_EXCEEDED',
        message: 'Too many requests for this account; please try again later',
      },
    });
    return true;
  } catch (error) {
    logger.error('Redis user rate limit unavailable; rejecting request', {
      requestId: req.requestId,
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
    res.status(503).json({
      success: false,
      error: {
        code: 'RATE_LIMITER_UNAVAILABLE',
        message: 'Request protection is temporarily unavailable. Please retry shortly.',
      },
    });
    return true;
  }
}

export function userRateLimit(
  maxRequests: number = config.rateLimit.userMax,
  windowMs: number = config.rateLimit.userWindowMs,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (await enforceUserRateLimit(req, res, maxRequests, windowMs)) return;
    next();
  };
}

// ============================================
// Idempotency Middleware
// ============================================

export function idempotencyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const idempotencyKey = req.headers['x-idempotency-key'] as string;

  if (!idempotencyKey) {
    return next();
  }

  // Validate key format (UUID)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(idempotencyKey)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_IDEMPOTENCY_KEY',
        message: 'Idempotency key must be a valid UUID',
      },
    });
    return;
  }

  // Store key in request for later use
  req.idempotencyKey = idempotencyKey;
  next();
}
