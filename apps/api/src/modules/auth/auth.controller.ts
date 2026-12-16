// Auth Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { authService } from './auth.service';
import { config } from '@ecommerce/config';
import { logger } from '@ecommerce/infrastructure';
import { AppError } from '@ecommerce/shared-types';

export const authController = {
  // Register new user
  register: asyncHandler(async (req: Request, res: Response) => {
    const { email, password, firstName, lastName, phone } = req.body;

    const result = await authService.register({
      email,
      password,
      firstName,
      lastName,
      phone,
    });

    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        verificationRequired: true,
      },
    });
  }),

  verifyEmail: asyncHandler(async (req: Request, res: Response) => {
    await authService.verifyEmail(req.body.token);
    res.json({ success: true, message: 'Email verified. You can now sign in.' });
  }),

  resendEmailVerification: asyncHandler(async (req: Request, res: Response) => {
    await authService.resendEmailVerification(req.body.email);
    res.json({ success: true, message: 'If the account needs verification, a new email has been sent.' });
  }),

  // Login
  login: asyncHandler(async (req: Request, res: Response) => {
    const { email, password, rememberMe } = req.body;

    const result = await authService.login({
      email,
      password,
      rememberMe,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Set refresh token cookie
    res.cookie('refresh_token', result.refreshToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000, // 30 days or 7 days
      path: '/',
    });

    // Set access token cookie
    res.cookie('access_token', result.accessToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: 15 * 60 * 1000, // 15 minutes
      path: '/',
    });

    res.json({
      success: true,
      data: {
        user: result.user,
        expiresIn: 15 * 60,
      },
    });
  }),

  googleLogin: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.googleLogin(req.body.credential, req.ip, req.headers['user-agent']);

    res.cookie('refresh_token', result.refreshToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.cookie('access_token', result.accessToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.json({ success: true, data: { user: result.user } });
  }),

  // Refresh access token
  refresh: asyncHandler(async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken;

    if (!refreshToken) {
      throw new AppError('REFRESH_TOKEN_REQUIRED', 'Refresh token required', 401);
    }

    const result = await authService.refreshToken(refreshToken, req.ip, req.headers['user-agent']);

    // Set new refresh token cookie (rotation)
    res.cookie('refresh_token', result.refreshToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: Math.max(0, result.refreshTokenExpiresAt.getTime() - Date.now()),
      path: '/',
    });

    // Set new access token cookie
    res.cookie('access_token', result.accessToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: 15 * 60 * 1000,
      path: '/',
    });

    res.json({
      success: true,
      data: {
        expiresIn: 15 * 60,
      },
    });
  }),

  // Logout
  logout: asyncHandler(async (req: Request, res: Response) => {
    if (req.session?.id) {
      await authService.logout(req.session.id);
    }

    // Clear cookies
    res.clearCookie('access_token', { path: '/', domain: config.cookies.domain });
    res.clearCookie('refresh_token', { path: '/', domain: config.cookies.domain });

    logger.info('User logged out', { userId: req.user?.id });

    res.json({ success: true, message: 'Logged out successfully' });
  }),

  // Logout from all devices
  logoutAll: asyncHandler(async (req: Request, res: Response) => {
    if (req.user?.id) {
      await authService.logoutAll(req.user.id);
    }

    // Clear cookies
    res.clearCookie('access_token', { path: '/', domain: config.cookies.domain });
    res.clearCookie('refresh_token', { path: '/', domain: config.cookies.domain });

    logger.info('User logged out from all devices', { userId: req.user?.id });

    res.json({ success: true, message: 'Logged out from all devices' });
  }),

  // Change password
  changePassword: asyncHandler(async (req: Request, res: Response) => {
    const { currentPassword, newPassword } = req.body;

    await authService.changePassword(req.user!.id, currentPassword, newPassword);

    // Logout from all devices after password change
    await authService.logoutAll(req.user!.id);

    // Clear cookies
    res.clearCookie('access_token', { path: '/', domain: config.cookies.domain });
    res.clearCookie('refresh_token', { path: '/', domain: config.cookies.domain });

    logger.info('Password changed', { userId: req.user?.id });

    res.json({ success: true, message: 'Password changed successfully. Please log in again.' });
  }),

  // Forgot password
  forgotPassword: asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body;

    await authService.forgotPassword(email);

    // Always return success to prevent email enumeration
    res.json({ success: true, message: 'If the email exists, a password reset link has been sent' });
  }),

  // Reset password
  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    const { token, password } = req.body;

    await authService.resetPassword(token, password);

    res.json({ success: true, message: 'Password reset successfully. Please log in.' });
  }),

  // Get current user
  getMe: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.getUserById(req.user!.id);

    res.json({
      success: true,
      data: { user },
    });
  }),
};
