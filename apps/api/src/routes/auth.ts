// Authentication Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, optionalAuthMiddleware, getOrCreateCsrfToken } from '../middleware/auth';
import { registerSchema, loginSchema, googleAuthSchema, changePasswordSchema, forgotPasswordSchema, resetPasswordSchema, refreshTokenSchema, verifyEmailSchema, resendEmailVerificationSchema } from '@ecommerce/validation';
import { validateBody } from '../middleware/validate';
import { authController } from '../modules/auth/auth.controller';
import { config } from '@ecommerce/config';

export const authRoutes = Router();

// ============================================
// Public Routes
// ============================================

// Register new user
authRoutes.post('/register',
  validateBody(registerSchema),
  asyncHandler(authController.register)
);

authRoutes.post('/verify-email',
  validateBody(verifyEmailSchema),
  asyncHandler(authController.verifyEmail)
);

authRoutes.post('/resend-verification',
  validateBody(resendEmailVerificationSchema),
  asyncHandler(authController.resendEmailVerification)
);

// Login
authRoutes.post('/login',
  validateBody(loginSchema),
  asyncHandler(authController.login)
);

// Google Identity Services sign-in and new-account creation
authRoutes.post('/google',
  validateBody(googleAuthSchema),
  asyncHandler(authController.googleLogin)
);

// Refresh access token (reads from cookie or body)
authRoutes.post('/refresh',
  validateBody(refreshTokenSchema),
  asyncHandler(authController.refresh)
);

// Forgot password
authRoutes.post('/forgot-password',
  validateBody(forgotPasswordSchema),
  asyncHandler(authController.forgotPassword)
);

// Reset password
authRoutes.post('/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(authController.resetPassword)
);

// ============================================
// Protected Routes
// ============================================

// Logout (requires valid session)
authRoutes.post('/logout',
  authMiddleware,
  asyncHandler(authController.logout)
);

// Logout from all devices
authRoutes.post('/logout-all',
  authMiddleware,
  asyncHandler(authController.logoutAll)
);

// Change password (requires current password)
authRoutes.post('/change-password',
  authMiddleware,
  validateBody(changePasswordSchema),
  asyncHandler(authController.changePassword)
);

// Get current user profile
authRoutes.get('/me',
  authMiddleware,
  asyncHandler(authController.getMe)
);

// Get CSRF token
authRoutes.get('/csrf-token',
  asyncHandler(async (_req, res) => {
    const csrfToken = getOrCreateCsrfToken(_req.cookies?.csrf_token);
    res.cookie('csrf_token', csrfToken, {
      httpOnly: true,
      secure: config.cookies.secure,
      sameSite: config.cookies.sameSite,
      domain: config.cookies.domain,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });
    res.json({ success: true, data: { csrfToken } });
  })
);

// Check auth status (for frontend)
authRoutes.get('/status',
  optionalAuthMiddleware,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        authenticated: !!req.user,
        user: req.user ? {
          id: req.user.id,
          email: req.user.email,
          role: req.user.role,
        } : null,
      },
    });
  })
);
