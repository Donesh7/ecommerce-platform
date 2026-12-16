import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@ecommerce/infrastructure', () => ({
  prisma: {
    session: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    passwordResetToken: { deleteMany: vi.fn(), create: vi.fn() },
  },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  eventEmitter: { emit: vi.fn().mockResolvedValue(undefined) },
  EVENTS: {},
}));

vi.mock('@ecommerce/config', () => ({
  config: {
    auth: { jwtSecret: 'unit-test-jwt-secret-with-enough-entropy', accessTokenExpiry: '15m' },
    security: { argon2: { memoryCost: 19456, timeCost: 2, parallelism: 1 } },
    email: { enabled: false },
  },
}));

vi.mock('@node-rs/argon2', () => ({ hash: vi.fn(), verify: vi.fn() }));
vi.mock('../../src/modules/auth/email.service', () => ({ emailService: { sendPasswordReset: vi.fn() } }));

import { logger, prisma } from '@ecommerce/infrastructure';
import { config } from '@ecommerce/config';
import { authService } from '../../src/modules/auth/auth.service';
import { emailService } from '../../src/modules/auth/email.service';

const sessionFindUnique = vi.mocked(prisma.session.findUnique);

describe('authentication data minimization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.email.enabled = false;
  });

  it('validates a session with a safe user selection and omits stored credentials and request metadata', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date('2027-02-01T00:00:00.000Z');
    sessionFindUnique.mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      expiresAt,
      createdAt,
      user: {
        id: 'user-1',
        email: 'customer@example.test',
        firstName: 'Test',
        lastName: 'Customer',
        phone: null,
        avatar: null,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        emailVerified: false,
        lastLoginAt: null,
        createdAt,
        updatedAt: createdAt,
      },
    } as never);

    const result = await authService.validateSession('session-1');

    expect(sessionFindUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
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
    expect(result).toEqual({
      user: expect.objectContaining({ id: 'user-1', email: 'customer@example.test' }),
      session: { id: 'session-1', userId: 'user-1', expiresAt, createdAt },
    });
    expect(result?.session).not.toHaveProperty('token');
    expect(result?.session).not.toHaveProperty('refreshToken');
    expect(result?.session).not.toHaveProperty('ipAddress');
    expect(result?.session).not.toHaveProperty('userAgent');
    expect(result?.user).not.toHaveProperty('passwordHash');
    expect(result?.user).not.toHaveProperty('tokenVersion');
  });

  it('does not log SMTP exception text when password-reset delivery fails', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'user-2', email: 'customer@example.test' } as never);
    vi.mocked(prisma.passwordResetToken.deleteMany).mockResolvedValue({ count: 1 });
    vi.mocked(prisma.passwordResetToken.create).mockResolvedValue({} as never);
    vi.mocked(emailService.sendPasswordReset).mockRejectedValue(new Error('smtp.internal.example rejected secret=private'));
    config.email.enabled = true;

    await expect(authService.forgotPassword('customer@example.test')).rejects.toThrow('Could not send the password reset email');

    expect(logger.error).toHaveBeenCalledWith('Password reset email delivery failed', {
      userId: 'user-2',
      errorType: 'Error',
    });
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain('smtp.internal.example');
    config.email.enabled = false;
  });

  it('creates a one-hour hashed reset token and sends the raw token only by email', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'user-3', email: 'customer@example.test' } as never);
    vi.mocked(prisma.passwordResetToken.deleteMany).mockResolvedValue({ count: 0 } as never);
    vi.mocked(prisma.passwordResetToken.create).mockResolvedValue({} as never);
    vi.mocked(emailService.sendPasswordReset).mockResolvedValue(undefined);
    config.email.enabled = true;

    await authService.forgotPassword('CUSTOMER@example.test');

    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'customer@example.test' } });
    expect(prisma.passwordResetToken.create).toHaveBeenCalledTimes(1);
    const createArg = vi.mocked(prisma.passwordResetToken.create).mock.calls[0][0] as {
      data: { userId: string; token: string; expiresAt: Date };
    };
    const sendArg = vi.mocked(emailService.sendPasswordReset).mock.calls[0];
    expect(createArg.data.userId).toBe('user-3');
    expect(createArg.data.token).not.toBe(sendArg[1]);
    expect(sendArg[0]).toBe('customer@example.test');
    expect(createArg.data.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * 60 * 1000);
    expect(createArg.data.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 60 * 60 * 1000);
    config.email.enabled = false;
  });
});
