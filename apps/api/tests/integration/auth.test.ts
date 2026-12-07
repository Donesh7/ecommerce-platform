// Integration Tests - Auth API

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import supertest from 'supertest';
import { app } from '../../src/index';
import { createTestUser, loginTestUser, registerTestUser, cleanupTestData, closeTestConnections, getSetCookieHeaders } from '../utils/test-utils';
import { prisma } from '@ecommerce/infrastructure';

const request = supertest(app);
const csrfPost = (path: string) => request.post(path)
  .set('Cookie', 'csrf_token=test-csrf-token')
  .set('x-csrf-token', 'test-csrf-token');

describe('Auth API Integration Tests', () => {
  beforeAll(async () => {
    // Wait for app to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));
  });

  afterAll(async () => {
    await closeTestConnections();
  });

  beforeEach(async () => {
    await cleanupTestData();
  });

  describe('POST /api/v1/auth/register', () => {
    it('should register a new user successfully', async () => {
      const response = await csrfPost('/api/v1/auth/register')
        .send({
          email: 'newuser@example.com',
          password: 'Test123!',
          firstName: 'New',
          lastName: 'User',
          phone: '+15555550123',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toBeDefined();
      expect(response.body.data.user.email).toBe('newuser@example.com');
      expect(response.body.data.user.role).toBe('CUSTOMER');
      expect(response.body.data.user).not.toHaveProperty('passwordHash');
      expect(response.body.data.user).not.toHaveProperty('tokenVersion');
      expect(response.body.data.user).not.toHaveProperty('deletedAt');
    });

    it('should reject duplicate email', async () => {
      await createTestUser({ email: 'duplicate@example.com' });

      const response = await csrfPost('/api/v1/auth/register')
        .send({
          email: 'duplicate@example.com',
          password: 'Test123!',
          firstName: 'Duplicate',
          lastName: 'User',
          phone: '+15555550123',
        })
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('CONFLICT');
    });

    it('should validate required fields', async () => {
      const response = await csrfPost('/api/v1/auth/register')
        .send({
          email: 'invalid-email',
          password: 'weak',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should enforce password complexity', async () => {
      const response = await csrfPost('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: 'weak',
          firstName: 'Test',
          lastName: 'User',
          phone: '+15555550123',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login successfully with valid credentials', async () => {
      const user = await createTestUser({ email: 'login@example.com', password: 'Test123!' });

      const response = await csrfPost('/api/v1/auth/login')
        .send({
          email: 'login@example.com',
          password: 'Test123!',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.id).toBe(user.id);
      expect(response.body.data.user).not.toHaveProperty('passwordHash');
      expect(response.body.data.user).not.toHaveProperty('tokenVersion');
      expect(response.body.data.user).not.toHaveProperty('deletedAt');
      expect(response.body.data.accessToken).toBeUndefined();

      // Check cookies
      const cookies = getSetCookieHeaders(response);
      expect(cookies.some(c => c.startsWith('access_token=') && /httponly/i.test(c))).toBe(true);
      expect(cookies.some(c => c.startsWith('refresh_token=') && /httponly/i.test(c))).toBe(true);

      const rawRefreshToken = cookies.find(c => c.startsWith('refresh_token='))?.split(';')[0].slice('refresh_token='.length);
      const storedRefreshToken = await prisma.refreshToken.findFirst({ where: { userId: user.id } });
      const storedSession = await prisma.session.findFirst({ where: { userId: user.id } });
      expect(rawRefreshToken).toBeTruthy();
      expect(storedRefreshToken?.token).not.toBe(rawRefreshToken);
      expect(storedRefreshToken?.token).toMatch(/^[a-f0-9]{64}$/);
      expect(storedSession?.refreshToken).toBe(storedRefreshToken?.token);
    });

    it('should reject invalid password', async () => {
      await createTestUser({ email: 'login@example.com', password: 'Test123!' });

      const response = await csrfPost('/api/v1/auth/login')
        .send({
          email: 'login@example.com',
          password: 'WrongPassword!',
        })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('AUTHENTICATION_ERROR');
    });

    it('should reject non-existent user', async () => {
      const response = await csrfPost('/api/v1/auth/login')
        .send({
          email: 'nonexistent@example.com',
          password: 'Test123!',
        })
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('preserves the remember-me lifetime when rotating a refresh token', async () => {
      await createTestUser({ email: 'remember-refresh@example.com', password: 'Test123!' });
      const loginResponse = await csrfPost('/api/v1/auth/login')
        .send({ email: 'remember-refresh@example.com', password: 'Test123!', rememberMe: true })
        .expect(200);
      const loginCookies = getSetCookieHeaders(loginResponse);
      const loginRefreshCookie = loginCookies.find(cookie => cookie.startsWith('refresh_token='));
      const loginRefreshToken = loginRefreshCookie?.split(';')[0].slice('refresh_token='.length);
      expect(Number(loginRefreshCookie?.match(/max-age=(\d+)/i)?.[1])).toBeGreaterThan(29 * 24 * 60 * 60);

      const refreshResponse = await request.post('/api/v1/auth/refresh')
        .set('Cookie', `refresh_token=${loginRefreshToken}; csrf_token=test-csrf-token`)
        .set('x-csrf-token', 'test-csrf-token')
        .expect(200);
      const rotatedRefreshCookie = getSetCookieHeaders(refreshResponse).find(cookie => cookie.startsWith('refresh_token='));
      expect(Number(rotatedRefreshCookie?.match(/max-age=(\d+)/i)?.[1])).toBeGreaterThan(29 * 24 * 60 * 60);
    });

    it('should refresh access token with valid refresh token', async () => {
      await createTestUser({ email: 'refresh@example.com', password: 'Test123!' });
      const { refreshToken } = await loginTestUser('refresh@example.com', 'Test123!');

      const response = await request
        .post('/api/v1/auth/refresh')
        .set('Cookie', `refresh_token=${refreshToken}; csrf_token=test-csrf-token`)
        .set('x-csrf-token', 'test-csrf-token')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeUndefined();
      expect(response.body.data.expiresIn).toBe(900);

      // Rotated refresh and access tokens should remain HTTP-only cookies.
      const cookies = getSetCookieHeaders(response);
      expect(cookies.some(c => c.startsWith('refresh_token=') && /httponly/i.test(c))).toBe(true);
      expect(cookies.some(c => c.startsWith('access_token=') && /httponly/i.test(c))).toBe(true);
    });

    it('rotates a refresh token at most once under concurrent requests', async () => {
      await createTestUser({ email: 'refresh-race@example.com', password: 'Test123!' });
      const { refreshToken } = await loginTestUser('refresh-race@example.com', 'Test123!');

      const attempts = await Promise.all([1, 2].map(() => request
        .post('/api/v1/auth/refresh')
        .set('Cookie', `refresh_token=${refreshToken}; csrf_token=test-csrf-token`)
        .set('x-csrf-token', 'test-csrf-token')));

      expect(attempts.map(attempt => attempt.status).sort()).toEqual([200, 401]);
    });

    it('should reject invalid refresh token', async () => {
      const response = await request
        .post('/api/v1/auth/refresh')
        .set('Cookie', 'refresh_token=invalid-token; csrf_token=test-csrf-token')
        .set('x-csrf-token', 'test-csrf-token')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('AUTHENTICATION_ERROR');
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('should logout successfully', async () => {
      const { accessToken, refreshToken } = await registerTestUser({
        email: 'logout@example.com',
        password: 'Test123!',
        firstName: 'Logout',
        lastName: 'User',
      });
      const otherDevice = await loginTestUser('logout@example.com', 'Test123!');

      const response = await request
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Logged out successfully');

      // Cookies should be cleared
      const cookies = getSetCookieHeaders(response);
      expect(cookies.some(c => c.startsWith('access_token=;'))).toBe(true);

      await request.post('/api/v1/auth/refresh')
        .set('Cookie', `refresh_token=${refreshToken}; csrf_token=test-csrf-token`)
        .set('x-csrf-token', 'test-csrf-token')
        .expect(401);
      await request.post('/api/v1/auth/refresh')
        .set('Cookie', `refresh_token=${otherDevice.refreshToken}; csrf_token=test-csrf-token`)
        .set('x-csrf-token', 'test-csrf-token')
        .expect(200);
    });

    it('should require authentication', async () => {
      const response = await request
        .post('/api/v1/auth/logout')
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should return current user profile', async () => {
      const { accessToken, user } = await registerTestUser({
        email: 'me@example.com',
        password: 'Test123!',
        firstName: 'Me',
        lastName: 'User',
      });

      const response = await request
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user.id).toBe(user.id);
      expect(response.body.data.user.email).toBe(user.email);
    });

    it('should require authentication', async () => {
      const response = await request
        .get('/api/v1/auth/me')
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/change-password', () => {
    it('should change password successfully', async () => {
      const { accessToken } = await registerTestUser({
        email: 'changepass@example.com',
        password: 'Test123!',
        firstName: 'Change',
        lastName: 'Pass',
      });

      const response = await request
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          currentPassword: 'Test123!',
          newPassword: 'NewPass123!',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('Password changed successfully');
    });

    it('should reject incorrect current password', async () => {
      const { accessToken } = await registerTestUser({
        email: 'changepass2@example.com',
        password: 'Test123!',
        firstName: 'Change',
        lastName: 'Pass',
      });

      const response = await request
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          currentPassword: 'WrongPassword!',
          newPassword: 'NewPass123!',
        })
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/forgot-password', () => {
    it('sends a reset link through local SMTP when Mailpit is enabled, otherwise reports SMTP unavailable', async () => {
      if (process.env.PASSWORD_RESET_SMTP_TEST === 'true') {
        const email = `forgot-password-${Date.now()}@example.com`;
        const user = await createTestUser({ email });

        const response = await csrfPost('/api/v1/auth/forgot-password')
          .send({ email })
          .expect(200);
        expect(response.body.success).toBe(true);

        let resetToken: string | undefined;
        for (let attempt = 0; attempt < 20 && !resetToken; attempt += 1) {
          const inboxResponse = await fetch('http://127.0.0.1:8025/api/v1/messages');
          if (inboxResponse.ok) {
            const inbox = await inboxResponse.json() as { messages?: Array<{ ID?: string }> };
            const matchingMessage = inbox.messages?.find((message) => JSON.stringify(message).includes(email));
            if (matchingMessage?.ID) {
              const detailResponse = await fetch(`http://127.0.0.1:8025/api/v1/message/${encodeURIComponent(matchingMessage.ID)}`);
              if (detailResponse.ok) {
                const message = await detailResponse.json();
                resetToken = JSON.stringify(message).match(/reset-password\?token=([a-f0-9]{64})/i)?.[1];
              }
            }
          }
          if (!resetToken) await new Promise(resolve => setTimeout(resolve, 100));
        }

        expect(resetToken).toBeDefined();
        const storedResetToken = await prisma.passwordResetToken.findFirst({ where: { userId: user.id } });
        expect(storedResetToken?.token).not.toBe(resetToken);
        expect(storedResetToken?.token).toMatch(/^[a-f0-9]{64}$/);

        const passwordChoices = ['NewSecurePass123!', 'AnotherSecurePass123!'];
        const resetAttempts = await Promise.all(passwordChoices.map(password =>
          csrfPost('/api/v1/auth/reset-password').send({ token: resetToken, password })
        ));
        expect(resetAttempts.map(attempt => attempt.status).sort()).toEqual([200, 400]);
        const winningPassword = passwordChoices[resetAttempts.findIndex(attempt => attempt.status === 200)];
        await csrfPost('/api/v1/auth/login')
          .send({ email, password: winningPassword })
          .expect(200);
      } else {
        const response = await csrfPost('/api/v1/auth/forgot-password')
          .send({ email: 'customer@example.com' })
          .expect(503);

        expect(response.body.success).toBe(false);
        expect(response.body.error.code).toBe('EMAIL_NOT_CONFIGURED');
      }
    });
  });
});
