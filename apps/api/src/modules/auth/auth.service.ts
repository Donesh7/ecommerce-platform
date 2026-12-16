// Auth Service - Core Authentication Logic

import { User, UserStatus, UserRole } from '@prisma/client';
import { hash, verify } from '@node-rs/argon2';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '@ecommerce/infrastructure';
import { config } from '@ecommerce/config';
import { logger } from '@ecommerce/infrastructure';
import { eventEmitter, EVENTS } from '@ecommerce/infrastructure';
import {
  AuthenticationError,
  ValidationError,
  ConflictError,
  NotFoundError,
} from '@ecommerce/shared-types';
import { createHash, createPublicKey, randomBytes, verify as verifySignature } from 'crypto';
import type { JsonWebKey } from 'crypto';
import { AppError } from '@ecommerce/shared-types';
import { emailService } from './email.service';
import type { SignOptions } from 'jsonwebtoken';

type UserProfile = Omit<User, 'passwordHash' | 'tokenVersion' | 'deletedAt'>;
type ValidatedSession = {
  id: string;
  userId: string;
  expiresAt: Date;
  createdAt: Date;
};
type ValidatedSessionUser = Pick<UserProfile, 'id' | 'email' | 'firstName' | 'lastName' | 'phone' | 'avatar' | 'role' | 'status' | 'emailVerified' | 'lastLoginAt' | 'createdAt' | 'updatedAt'>;

// ============================================
// Types
// ============================================

interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

interface LoginInput {
  email: string;
  password: string;
  rememberMe?: boolean;
  ipAddress?: string;
  userAgent?: string;
}

interface AuthResult {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

interface GoogleIdClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  given_name?: string;
  family_name?: string;
  name?: string;
  picture?: string;
  exp?: number;
  iat?: number;
}

interface GoogleJwk {
  kid: string;
  alg?: string;
  use?: string;
  [key: string]: unknown;
}

let googleKeysCache: { keys: GoogleJwk[]; expiresAt: number } | null = null;

function hashOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

interface JWTPayload {
  sub: string;
  email: string;
  role: UserRole;
  sessionId: string;
  tokenVersion: number;
  iat: number;
  exp: number;
}

// ============================================
// Auth Service
// ============================================

export const authService = {
  // Register new user
  async register(input: RegisterInput): Promise<{ user: UserProfile }> {
    const { email, password, firstName, lastName, phone } = input;

    if (!config.email.enabled) {
      throw new AppError('EMAIL_NOT_CONFIGURED', 'Registration is unavailable because verification email delivery is not configured.', 503);
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictError('Email already registered');
    }

    // Hash password with Argon2id
    const passwordHash = await hash(password, {
      memoryCost: config.security.argon2.memoryCost,
      timeCost: config.security.argon2.timeCost,
      parallelism: config.security.argon2.parallelism,
    });

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        firstName,
        lastName,
        phone,
        role: UserRole.CUSTOMER,
        status: UserStatus.PENDING_VERIFICATION,
        emailVerified: false,
      },
    });

    const verificationToken = randomBytes(32).toString('hex');
    const storedToken = hashOpaqueToken(verificationToken);
    try {
      await prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          token: storedToken,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      await emailService.sendEmailVerification(user.email, verificationToken);
    } catch (error) {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      logger.error('Verification email delivery failed during registration', {
        userId: user.id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      throw new AppError('VERIFICATION_EMAIL_DELIVERY_FAILED', 'We could not send the verification email. Please try again later.', 503);
    }

    logger.info('User registered and verification email sent', { userId: user.id });
    return { user: toUserProfile(user) };
  },

  async verifyEmail(token: string): Promise<void> {
    const tokenHash = hashOpaqueToken(token);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const tokenRecord = await tx.emailVerificationToken.findUnique({
        where: { token: tokenHash },
        select: { id: true, userId: true, expiresAt: true },
      });
      if (!tokenRecord || tokenRecord.expiresAt <= now) {
        throw new ValidationError('This verification link is invalid or expired. Request a new one.');
      }

      const consumed = await tx.emailVerificationToken.deleteMany({
        where: { id: tokenRecord.id, expiresAt: { gt: now } },
      });
      if (consumed.count !== 1) {
        throw new ValidationError('This verification link is invalid or expired. Request a new one.');
      }

      const activated = await tx.user.updateMany({
        where: { id: tokenRecord.userId, status: UserStatus.PENDING_VERIFICATION, emailVerified: false },
        data: { status: UserStatus.ACTIVE, emailVerified: true },
      });
      if (activated.count !== 1) {
        throw new ValidationError('This verification link is invalid or expired. Request a new one.');
      }
    });

    logger.info('Email address verified');
  },

  async resendEmailVerification(email: string): Promise<void> {
    if (!config.email.enabled) {
      throw new AppError('EMAIL_NOT_CONFIGURED', 'Email verification is unavailable because SMTP email delivery is not configured.', 503);
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, emailVerified: true, status: true },
    });
    if (!user || user.emailVerified || user.status !== UserStatus.PENDING_VERIFICATION) return;

    await prisma.emailVerificationToken.deleteMany({ where: { userId: user.id } });
    const verificationToken = randomBytes(32).toString('hex');
    const storedToken = hashOpaqueToken(verificationToken);
    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        token: storedToken,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    try {
      await emailService.sendEmailVerification(user.email, verificationToken);
    } catch (error) {
      await prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, token: storedToken } });
      logger.error('Verification email resend failed', {
        userId: user.id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      throw new AppError('VERIFICATION_EMAIL_DELIVERY_FAILED', 'We could not send the verification email. Please try again later.', 503);
    }

    logger.info('Verification email resent', { userId: user.id });
  },

  // Login user
  async login(input: LoginInput): Promise<AuthResult> {
    const { email, password, rememberMe, ipAddress, userAgent } = input;

    // Find user
    let user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      // Use same timing to prevent email enumeration - just throw
      throw new AuthenticationError('Invalid credentials');
    }

    // Verify password
    const isValid = await verify(user.passwordHash, password);
    if (!isValid) {
      throw new AuthenticationError('Invalid credentials');
    }

    if (!user.emailVerified || user.status === UserStatus.PENDING_VERIFICATION) {
      throw new AuthenticationError('Please verify your email address before signing in.');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new AuthenticationError('This account is not active.');
    }

    // Create session
    const sessionId = uuidv4();
    const refreshToken = randomBytes(64).toString('hex');
    const storedRefreshToken = hashOpaqueToken(refreshToken);
    const expiresAt = new Date(
      Date.now() + (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000
    );

    await prisma.$transaction(async (tx) => {
      // Create session
      await tx.session.create({
        data: {
          id: sessionId,
          userId: user.id,
          token: randomBytes(32).toString('hex'),
          refreshToken: storedRefreshToken,
          userAgent,
          ipAddress,
          expiresAt,
        },
      });

      // Create refresh token record
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          token: storedRefreshToken,
          tokenVersion: user.tokenVersion,
          userAgent,
          ipAddress,
          expiresAt,
        },
      });

      // Update last login
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    });

    // Generate access token
    const accessToken = generateAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionId,
      tokenVersion: user.tokenVersion,
    });

    // Emit login event
    eventEmitter.emit(EVENTS.USER_LOGIN, {
      userId: user.id,
      email: user.email,
      ipAddress,
      userAgent,
    }).catch(() => {});

    logger.info('User logged in', { userId: user.id });

    return { user: toUserProfile(user), accessToken, refreshToken };
  },

  async googleLogin(credential: string, ipAddress?: string, userAgent?: string): Promise<AuthResult> {
    const clientId = config.auth.googleClientId;
    if (!clientId) {
      throw new AppError('GOOGLE_LOGIN_NOT_CONFIGURED', 'Google sign-in is not configured. Set GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID.', 503);
    }

    let claims: GoogleIdClaims;
    let header: { alg?: string; kid?: string };
    try {
      const parts = credential.split('.');
      if (parts.length !== 3) throw new Error('Malformed credential');
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported credential');

      const keys = await getGoogleSigningKeys();
      const key = keys.find(candidate => candidate.kid === header.kid && candidate.alg === 'RS256' && candidate.use === 'sig');
      if (!key) throw new Error('Google signing key not found');
      const publicKey = createPublicKey({ key: key as unknown as JsonWebKey, format: 'jwk' });
      const signature = Buffer.from(parts[2], 'base64url');
      if (!verifySignature('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, signature)) {
        throw new Error('Credential signature is invalid');
      }
    } catch {
      throw new AuthenticationError('Google sign-in could not be verified. Please try again.');
    }

    const googleCredentialExpiresAt = Number(claims.exp) * 1000;
    const issuedAt = Number(claims.iat) * 1000;
    if (
      claims.aud !== clientId ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss || '') ||
      !claims.sub ||
      !claims.email ||
      claims.email_verified !== true && claims.email_verified !== 'true' ||
      !Number.isFinite(googleCredentialExpiresAt) || googleCredentialExpiresAt <= Date.now() ||
      !Number.isFinite(issuedAt) || issuedAt > Date.now() + 60_000
    ) {
      throw new AuthenticationError('Google account or credential is not valid.');
    }

    const email = claims.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email } });
    if (user?.deletedAt) {
      throw new AuthenticationError('This account is unavailable.');
    }
    if (user && user.status !== UserStatus.ACTIVE && user.status !== UserStatus.PENDING_VERIFICATION) {
      throw new AuthenticationError('This account is not active.');
    }

    if (!user) {
      const passwordHash = await hash(randomBytes(48).toString('hex'), {
        memoryCost: config.security.argon2.memoryCost,
        timeCost: config.security.argon2.timeCost,
        parallelism: config.security.argon2.parallelism,
      });
      const nameParts = (claims.name || '').trim().split(/\s+/).filter(Boolean);
      user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName: (claims.given_name || nameParts[0] || 'Google').slice(0, 50),
          lastName: (claims.family_name || nameParts.slice(1).join(' ') || 'User').slice(0, 50),
          avatar: claims.picture,
          role: UserRole.CUSTOMER,
          status: UserStatus.ACTIVE,
          emailVerified: true,
        },
      });
    } else if (!user.emailVerified || user.status === UserStatus.PENDING_VERIFICATION) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true, status: UserStatus.ACTIVE },
      });
    }

    const sessionId = uuidv4();
    const refreshToken = randomBytes(64).toString('hex');
    const storedRefreshToken = hashOpaqueToken(refreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await prisma.$transaction(async tx => {
      await tx.session.create({
        data: { id: sessionId, userId: user!.id, token: randomBytes(32).toString('hex'), refreshToken: storedRefreshToken, userAgent, ipAddress, expiresAt },
      });
      await tx.refreshToken.create({
        data: { userId: user!.id, token: storedRefreshToken, tokenVersion: user!.tokenVersion, userAgent, ipAddress, expiresAt },
      });
      await tx.user.update({ where: { id: user!.id }, data: { lastLoginAt: new Date() } });
    });

    const accessToken = generateAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      sessionId,
      tokenVersion: user.tokenVersion,
    });
    eventEmitter.emit(EVENTS.USER_LOGIN, { userId: user.id, email, ipAddress, userAgent }).catch(() => {});
    logger.info('User signed in with Google', { userId: user.id });
    return { user: toUserProfile(user), accessToken, refreshToken };
  },

  // Refresh access token with rotation
  async refreshToken(
    refreshToken: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<{ accessToken: string; refreshToken: string; refreshTokenExpiresAt: Date }> {
    // Find refresh token
    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { token: hashOpaqueToken(refreshToken) },
      include: {
        user: {
          select: { id: true, email: true, role: true, status: true, tokenVersion: true },
        },
      },
    });

    if (!tokenRecord) {
      throw new AuthenticationError('Invalid refresh token');
    }

    // Check if revoked or expired
    if (tokenRecord.revokedAt || tokenRecord.expiresAt < new Date()) {
      throw new AuthenticationError('Refresh token expired or revoked');
    }

    // Check user status
    if (tokenRecord.user.status !== UserStatus.ACTIVE) {
      throw new AuthenticationError('Account is not active');
    }

    // Verify token version matches
    if (tokenRecord.tokenVersion !== tokenRecord.user.tokenVersion) {
      // Token version mismatch - possible token reuse attack
      // Revoke all user tokens
      await prisma.refreshToken.updateMany({
        where: { userId: tokenRecord.userId },
        data: { revokedAt: new Date() },
      });
      await prisma.session.updateMany({
        where: { userId: tokenRecord.userId },
        data: { expiresAt: new Date() },
      });
      throw new AuthenticationError('Token revoked due to security concern');
    }

    // Rotate refresh token
    const newRefreshToken = randomBytes(64).toString('hex');
    const storedNewRefreshToken = hashOpaqueToken(newRefreshToken);
    const newSessionId = uuidv4();
    const refreshLifetimeMs = tokenRecord.expiresAt.getTime() - tokenRecord.createdAt.getTime();
    const expiresAt = new Date(Date.now() + refreshLifetimeMs);

    await prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: { id: tokenRecord.userId },
        select: { tokenVersion: true, status: true },
      });
      if (!currentUser || currentUser.status !== UserStatus.ACTIVE || currentUser.tokenVersion !== tokenRecord.tokenVersion) {
        throw new AuthenticationError('Refresh token expired or revoked');
      }

      // Atomically claim this one-time token so concurrent refresh requests cannot both rotate it.
      const now = new Date();
      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: tokenRecord.id,
          revokedAt: null,
          expiresAt: { gt: now },
          tokenVersion: currentUser.tokenVersion,
        },
        data: { revokedAt: now },
      });
      if (claimed.count !== 1) throw new AuthenticationError('Refresh token expired or revoked');

      // Create new refresh token
      await tx.refreshToken.create({
        data: {
          userId: tokenRecord.userId,
          token: storedNewRefreshToken,
          tokenVersion: tokenRecord.user.tokenVersion,
          userAgent,
          ipAddress,
          expiresAt,
        },
      });

      // Create new session
      await tx.session.create({
        data: {
          id: newSessionId,
          userId: tokenRecord.userId,
          token: randomBytes(32).toString('hex'),
          refreshToken: storedNewRefreshToken,
          userAgent,
          ipAddress,
          expiresAt,
        },
      });

      // Expire old session
      await tx.session.updateMany({
        where: { userId: tokenRecord.userId, refreshToken: hashOpaqueToken(refreshToken) },
        data: { expiresAt: new Date() },
      });
    });

    // Generate new access token
    const accessToken = generateAccessToken({
      sub: tokenRecord.user.id,
      email: tokenRecord.user.email,
      role: tokenRecord.user.role,
      sessionId: newSessionId,
      tokenVersion: tokenRecord.user.tokenVersion,
    });

    return { accessToken, refreshToken: newRefreshToken, refreshTokenExpiresAt: expiresAt };
  },

  // Logout (revoke session)
  async logout(sessionId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const session = await tx.session.findUnique({
        where: { id: sessionId },
        select: { userId: true, refreshToken: true },
      });
      if (!session) return;

      const now = new Date();
      await tx.session.update({ where: { id: sessionId }, data: { expiresAt: now } });
      await tx.refreshToken.updateMany({
        where: { userId: session.userId, token: session.refreshToken, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  },

  // Logout from all devices
  async logoutAll(userId: string): Promise<void> {
    // Increment token version to invalidate all refresh tokens
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });

    // Expire all sessions
    await prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date() },
    });

    // Revoke all refresh tokens
    await prisma.refreshToken.updateMany({
      where: { userId },
      data: { revokedAt: new Date() },
    });

    logger.info('User logged out from all devices', { userId });
  },

  // Change password
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('User');
    }

    const isValid = await verify(user.passwordHash, currentPassword);
    if (!isValid) {
      throw new AuthenticationError('Current password is incorrect');
    }

    // Hash new password
    const passwordHash = await hash(newPassword, {
      memoryCost: config.security.argon2.memoryCost,
      timeCost: config.security.argon2.timeCost,
      parallelism: config.security.argon2.parallelism,
    });

    // Update password and increment token version (logs out all sessions)
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    // Emit password changed event
    eventEmitter.emit(EVENTS.PASSWORD_CHANGED, { userId }).catch(() => {});

    logger.info('Password changed', { userId });
  },

  // Forgot password - send reset email
  async forgotPassword(email: string): Promise<void> {
    if (!config.email.enabled) {
      throw new AppError('EMAIL_NOT_CONFIGURED', 'Password recovery is unavailable because SMTP email delivery is not configured.', 503);
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Always return success to prevent email enumeration
    if (!user) return;

    // Create password reset token
    const resetToken = randomBytes(32).toString('hex');
    const storedToken = hashOpaqueToken(resetToken);
    await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        token: storedToken,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
      },
    });

    try {
      await emailService.sendPasswordReset(user.email, resetToken);
    } catch (error) {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, token: storedToken } });
      logger.error('Password reset email delivery failed', {
        userId: user.id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      throw new AppError('PASSWORD_RESET_DELIVERY_FAILED', 'Could not send the password reset email. Please try again later.', 503);
    }

    logger.info('Password reset requested', { userId: user.id });
  },

  // Reset password with token
  async resetPassword(token: string, password: string): Promise<void> {
    const tokenRecord = await prisma.passwordResetToken.findUnique({
      where: { token: hashOpaqueToken(token) },
      include: { user: { select: { status: true } } },
    });

    if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
      throw new ValidationError('Invalid or expired reset token');
    }

    // Hash new password
    const passwordHash = await hash(password, {
      memoryCost: config.security.argon2.memoryCost,
      timeCost: config.security.argon2.timeCost,
      parallelism: config.security.argon2.parallelism,
    });

    await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) {
        throw new ValidationError('Invalid or expired reset token');
      }

      // Update password and increment token version
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
        },
      });

      // Revoke all sessions and refresh tokens
      await tx.session.updateMany({
        where: { userId: tokenRecord.userId },
        data: { expiresAt: new Date() },
      });
      await tx.refreshToken.updateMany({
        where: { userId: tokenRecord.userId },
        data: { revokedAt: new Date() },
      });
    });

    logger.info('Password reset completed', { userId: tokenRecord.userId });
  },

  // Get user by ID
  async getUserById(userId: string): Promise<UserProfile | null> {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatar: true,
        role: true,
        status: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  // Validate session
  async validateSession(sessionId: string): Promise<{ user: ValidatedSessionUser; session: ValidatedSession } | null> {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            avatar: true,
            role: true,
            status: true,
            emailVerified: true,
            lastLoginAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    if (session.user.status !== UserStatus.ACTIVE) {
      return null;
    }

    const { user, ...validatedSession } = session;
    return { user, session: validatedSession };
  },
};

function toUserProfile(user: User): UserProfile {
  const { id, email, firstName, lastName, phone, avatar, role, status, emailVerified, lastLoginAt, createdAt, updatedAt } = user;
  return { id, email, firstName, lastName, phone, avatar, role, status, emailVerified, lastLoginAt, createdAt, updatedAt };
}

async function getGoogleSigningKeys(): Promise<GoogleJwk[]> {
  if (googleKeysCache && googleKeysCache.expiresAt > Date.now()) return googleKeysCache.keys;

  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Could not fetch Google signing keys');

  const body = await response.json() as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error('Google signing keys are unavailable');
  const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] || 3600);
  googleKeysCache = {
    keys: body.keys,
    expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 21600) * 1000,
  };
  return googleKeysCache.keys;
}

// ============================================
// JWT Token Generation
// ============================================

function generateAccessToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, config.auth.jwtSecret, {
    expiresIn: config.auth.accessTokenExpiry as SignOptions['expiresIn'],
    issuer: 'ecommerce-api',
    audience: 'ecommerce-client',
  });
}

