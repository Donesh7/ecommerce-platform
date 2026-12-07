// User Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, requirePermission, requireSuperAdmin } from '../middleware/auth';
import { updateProfileSchema, updateUserRoleSchema, updateUserStatusSchema, adminUserFiltersSchema, paginationSchema, userNotificationsQuerySchema } from '@ecommerce/validation';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { userController } from '../modules/users/user.controller';
import { uuidSchema } from '@ecommerce/validation';
import { z } from 'zod';
import { auditAdminAction } from '../middleware/audit';

export const userRoutes = Router();

// All user routes require authentication
userRoutes.use(authMiddleware);

// ============================================
// Current User Routes
// ============================================

// Get current user profile
userRoutes.get('/me', asyncHandler(userController.getProfile));

// Update current user profile
userRoutes.patch('/me', validateBody(updateProfileSchema), asyncHandler(userController.updateProfile));

// Delete current user account
userRoutes.delete('/me', asyncHandler(userController.deleteAccount));

// Get current user's addresses
userRoutes.get('/me/addresses', asyncHandler(userController.getAddresses));

// Get current user's orders
userRoutes.get('/me/orders', validateQuery(paginationSchema), asyncHandler(userController.getOrders));

// Get current user's reviews
userRoutes.get('/me/reviews', validateQuery(paginationSchema), asyncHandler(userController.getReviews));

// Get current user's wishlist
userRoutes.get('/me/wishlist', asyncHandler(userController.getWishlist));
userRoutes.post('/me/wishlist', validateBody(z.object({ productId: uuidSchema })), asyncHandler(userController.addWishlistItem));
userRoutes.delete('/me/wishlist/:productId', validateParams(uuidSchema), asyncHandler(userController.removeWishlistItem));
userRoutes.get('/me/wishlist/check/:productId', validateParams(uuidSchema), asyncHandler(userController.checkWishlistItem));

// Get current user's notifications
userRoutes.get('/me/notifications', validateQuery(userNotificationsQuerySchema), asyncHandler(userController.getNotifications));
userRoutes.patch('/me/notifications/read-all', asyncHandler(userController.markAllNotificationsRead));
userRoutes.patch('/me/notifications/:notificationId/read', validateParams(uuidSchema), asyncHandler(userController.markNotificationRead));

// ============================================
// Admin Routes (require admin role)
// ============================================

userRoutes.get('/roles', requireSuperAdmin, asyncHandler(userController.listRolesAndPermissions));
userRoutes.patch('/roles/:roleName/permissions', requireSuperAdmin, auditAdminAction('ROLE_PERMISSIONS_UPDATED', 'Role'), validateBody(z.object({
  permissions: z.array(z.string().trim().min(1).max(100)).max(100),
}).strict()), asyncHandler(userController.updateRolePermissions));

// Get all users (admin)
userRoutes.get('/',
  requirePermission('user:read'),
  validateQuery(adminUserFiltersSchema),
  asyncHandler(userController.getUsers)
);

// Get user by ID (admin)
userRoutes.get('/:id',
  requirePermission('user:read'),
  validateParams(uuidSchema),
  asyncHandler(userController.getUserById)
);

// Update user role (super admin only)
userRoutes.patch('/:id/role',
  requireSuperAdmin,
  auditAdminAction('USER_ROLE_UPDATED', 'User'),
  validateParams(uuidSchema),
  validateBody(updateUserRoleSchema),
  asyncHandler(userController.updateUserRole)
);

// Update user status (admin)
userRoutes.patch('/:id/status',
  requirePermission('user:update'),
  auditAdminAction('USER_STATUS_UPDATED', 'User'),
  validateParams(uuidSchema),
  validateBody(updateUserStatusSchema),
  asyncHandler(userController.updateUserStatus)
);

// Delete user (super admin only)
userRoutes.delete('/:id',
  requireSuperAdmin,
  auditAdminAction('USER_DELETED', 'User'),
  validateParams(uuidSchema),
  asyncHandler(userController.deleteUser)
);
