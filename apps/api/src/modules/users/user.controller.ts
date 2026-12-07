// User Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { userService } from './user.service';
import { config } from '@ecommerce/config';
import { NotFoundError, AuthorizationError } from '@ecommerce/shared-types';

export const userController = {
  listRolesAndPermissions: asyncHandler(async (_req: Request, res: Response) => {
    const [roles, permissions] = await Promise.all([userService.listRolesAndPermissions(), userService.listPermissions()]);
    res.json({ success: true, data: { roles, permissions } });
  }),

  updateRolePermissions: asyncHandler(async (req: Request, res: Response) => {
    const role = await userService.updateRolePermissions(req.params.roleName, req.body.permissions);
    res.json({ success: true, data: { role } });
  }),

  // Get current user profile
  getProfile: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getProfile(req.user!.id);
    res.json({ success: true, data: { user } });
  }),

  // Update current user profile
  updateProfile: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateProfile(req.user!.id, req.body);
    res.json({ success: true, data: { user } });
  }),

  // Delete current user account
  deleteAccount: asyncHandler(async (req: Request, res: Response) => {
    await userService.deleteAccount(req.user!.id);

    // Clear cookies
    res.clearCookie('access_token', { path: '/', domain: config.cookies.domain });
    res.clearCookie('refresh_token', { path: '/', domain: config.cookies.domain });
    res.clearCookie('csrf_token', { path: '/', domain: config.cookies.domain });

    res.json({ success: true, message: 'Account deleted successfully' });
  }),

  // Get current user's addresses
  getAddresses: asyncHandler(async (req: Request, res: Response) => {
    const addresses = await userService.getAddresses(req.user!.id);
    res.json({ success: true, data: { addresses } });
  }),

  // Get current user's orders
  getOrders: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, status } = req.query;
    const result = await userService.getOrders(req.user!.id, {
      page: Number(page),
      limit: Number(limit),
      status: status as string,
    });
    res.json({ success: true, data: result });
  }),

  // Get current user's reviews
  getReviews: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20 } = req.query;
    const result = await userService.getReviews(req.user!.id, {
      page: Number(page),
      limit: Number(limit),
    });
    res.json({ success: true, data: result });
  }),

  // Get current user's wishlist
  getWishlist: asyncHandler(async (req: Request, res: Response) => {
    const wishlist = await userService.getWishlist(req.user!.id);
    res.json({ success: true, data: { wishlist } });
  }),

  addWishlistItem: asyncHandler(async (req: Request, res: Response) => {
    const item = await userService.addWishlistItem(req.user!.id, req.body.productId);
    res.status(201).json({ success: true, data: { item } });
  }),

  removeWishlistItem: asyncHandler(async (req: Request, res: Response) => {
    await userService.removeWishlistItem(req.user!.id, req.params.productId);
    res.json({ success: true, message: 'Removed from wishlist' });
  }),

  checkWishlistItem: asyncHandler(async (req: Request, res: Response) => {
    const isWishlisted = await userService.hasWishlistItem(req.user!.id, req.params.productId);
    res.json({ success: true, data: { isWishlisted } });
  }),

  // Get current user's notifications
  getNotifications: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, unreadOnly } = req.query;
    const result = await userService.getNotifications(req.user!.id, {
      page: Number(page),
      limit: Number(limit),
      unreadOnly: (unreadOnly as unknown) === true || unreadOnly === 'true',
    });
    res.json({ success: true, data: result });
  }),

  markNotificationRead: asyncHandler(async (req: Request, res: Response) => {
    const updated = await userService.markNotificationRead(req.user!.id, req.params.notificationId);
    if (!updated) throw new NotFoundError('Notification', req.params.notificationId);
    res.json({ success: true, message: 'Notification marked as read' });
  }),

  markAllNotificationsRead: asyncHandler(async (req: Request, res: Response) => {
    const updatedCount = await userService.markAllNotificationsRead(req.user!.id);
    res.json({ success: true, data: { updatedCount } });
  }),

  // Admin: Get all users
  getUsers: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, role, status, search, startDate, endDate } = req.query;
    const result = await userService.getUsers({
      page: Number(page),
      limit: Number(limit),
      role: role as string,
      status: status as string,
      search: search as string,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
    });
    res.json({ success: true, data: result });
  }),

  // Admin: Get user by ID
  getUserById: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getUserById(req.params.id);
    if (!user) {
      throw new NotFoundError('User', req.params.id);
    }
    res.json({ success: true, data: { user } });
  }),

  // Super Admin: Update user role
  updateUserRole: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateUserRole(req.params.id, req.body.role, req.user!.id);
    res.json({ success: true, data: { user } });
  }),

  // Admin: Update user status
  updateUserStatus: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateUserStatus(req.params.id, req.body.status, req.user!.id);
    res.json({ success: true, data: { user } });
  }),

  // Super Admin: Delete user
  deleteUser: asyncHandler(async (req: Request, res: Response) => {
    // Prevent self-deletion
    if (req.params.id === req.user!.id) {
      throw new AuthorizationError('Cannot delete your own account');
    }
    await userService.deleteUser(req.params.id);
    res.json({ success: true, message: 'User deleted successfully' });
  }),
};
