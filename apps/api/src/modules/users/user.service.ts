// User Service

import { User, UserRole, UserStatus, ProductStatus, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { NotFoundError, ValidationError, AuthorizationError } from '@ecommerce/shared-types';
import { PaginatedResponse } from '@ecommerce/shared-types';

type UserProfile = Omit<User, 'passwordHash' | 'tokenVersion' | 'deletedAt'>;
type UserSummary = Pick<User, 'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'status'>;

export const userService = {
  async listRolesAndPermissions() {
    return prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: { permissions: { include: { permission: true }, orderBy: { permission: { name: 'asc' } } } },
    });
  },

  async updateRolePermissions(roleName: string, permissionNames: string[]) {
    const role = await prisma.role.findUnique({ where: { name: roleName } });
    if (!role) throw new NotFoundError('Role', roleName);
    const permissions = await prisma.permission.findMany({ where: { name: { in: permissionNames } }, select: { id: true, name: true } });
    if (permissions.length !== new Set(permissionNames).size) {
      throw new ValidationError('One or more permission names are invalid.');
    }
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissions.length) {
        await tx.rolePermission.createMany({ data: permissions.map(({ id }) => ({ roleId: role.id, permissionId: id })) });
      }
    });
    logger.info('Role permissions updated', { roleName, permissionCount: permissions.length });
    return prisma.role.findUniqueOrThrow({
      where: { id: role.id },
      include: { permissions: { include: { permission: true }, orderBy: { permission: { name: 'asc' } } } },
    });
  },

  async listPermissions() {
    return prisma.permission.findMany({ orderBy: { name: 'asc' } });
  },

  // Get user profile
  async getProfile(userId: string): Promise<UserProfile | null> {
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

  // Update user profile
  async updateProfile(userId: string, data: {
    firstName?: string;
    lastName?: string;
    phone?: string | null;
    avatar?: string | null;
  }): Promise<UserProfile> {
    const user = await prisma.user.update({
      where: { id: userId },
      data,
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

    logger.info('User profile updated', { userId });
    return user;
  },

  // Delete user account (soft delete)
  async deleteAccount(userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.INACTIVE,
          deletedAt: now,
          email: `deleted_${Date.now()}_${userId}@deleted.local`,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.session.updateMany({ where: { userId }, data: { expiresAt: now } });
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    });

    logger.info('User account deleted', { userId });
  },

  // Get user addresses
  async getAddresses(userId: string) {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  },

  // Get user orders
  async getOrders(userId: string, params: {
    page: number;
    limit: number;
    status?: string;
  }): Promise<PaginatedResponse<any>> {
    const { page, limit, status } = params;
    const where: Prisma.OrderWhereInput = { userId };
    if (status) where.status = status as any;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true, slug: true, images: { where: { isPrimary: true }, take: 1 } } },
            },
          },
          payments: { select: { id: true, status: true, amount: true, provider: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  // Get user reviews
  async getReviews(userId: string, params: {
    page: number;
    limit: number;
  }): Promise<PaginatedResponse<any>> {
    const { page, limit } = params;

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          product: { select: { id: true, name: true, slug: true, images: { where: { isPrimary: true }, take: 1 } } },
        },
      }),
      prisma.review.count({ where: { userId } }),
    ]);

    return {
      data: reviews,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  // Get user wishlist
  async getWishlist(userId: string) {
    return prisma.wishlist.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            compareAtPrice: true,
            images: { where: { isPrimary: true }, take: 1 },
            inventory: { select: { quantity: true } },
            status: true,
          },
        },
      },
    });
  },

  async addWishlistItem(userId: string, productId: string) {
    const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null, status: ProductStatus.ACTIVE } });
    if (!product) throw new NotFoundError('Product', productId);
    return prisma.wishlist.upsert({
      where: { userId_productId: { userId, productId } },
      update: {},
      create: { userId, productId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            compareAtPrice: true,
            images: { where: { isPrimary: true }, take: 1 },
          },
        },
      },
    });
  },

  async removeWishlistItem(userId: string, productId: string) {
    await prisma.wishlist.deleteMany({ where: { userId, productId } });
  },

  async hasWishlistItem(userId: string, productId: string) {
    return (await prisma.wishlist.count({ where: { userId, productId } })) > 0;
  },

  // Get user notifications
  async getNotifications(userId: string, params: {
    page: number;
    limit: number;
    unreadOnly?: boolean;
  }): Promise<PaginatedResponse<any>> {
    const { page, limit, unreadOnly } = params;
    const where: Prisma.NotificationWhereInput = { userId };
    if (unreadOnly) where.isRead = false;

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.notification.count({ where }),
    ]);

    return {
      data: notifications,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  async markNotificationRead(userId: string, notificationId: string): Promise<boolean> {
    const result = await prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true, readAt: new Date() },
    });
    return result.count > 0;
  },

  async markAllNotificationsRead(userId: string): Promise<number> {
    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return result.count;
  },

  // Admin: Get all users with filters
  async getUsers(params: {
    page: number;
    limit: number;
    role?: string;
    status?: string;
    search?: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<PaginatedResponse<UserProfile>> {
    const { page, limit, role, status, search, startDate, endDate } = params;

    const where: Prisma.UserWhereInput = {};

    if (role) where.role = role as UserRole;
    if (status) where.status = status as UserStatus;
    if (search) {
      where.OR = [
        { email: { contains: search } },
        { firstName: { contains: search } },
        { lastName: { contains: search } },
      ];
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }


    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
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
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  },

  // Admin: Get user by ID
  async getUserById(userId: string): Promise<(UserProfile & { _count: { orders: number; reviews: number; addresses: number; wishlist: number } }) | null> {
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
        _count: {
          select: {
            orders: true,
            reviews: true,
            addresses: true,
            wishlist: true,
          },
        },
      },
    });
  },

  // Super Admin: Update user role
  async updateUserRole(userId: string, role: UserRole, actorUserId: string): Promise<UserSummary> {
    if (userId === actorUserId && role !== UserRole.SUPER_ADMIN) {
      throw new AuthorizationError('You cannot remove your own super-admin access');
    }
    const user = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
      if (!current) throw new NotFoundError('User', userId);
      if (current.role === UserRole.SUPER_ADMIN && current.status === UserStatus.ACTIVE && role !== UserRole.SUPER_ADMIN) {
        const activeSuperAdmins = await tx.user.count({ where: { role: UserRole.SUPER_ADMIN, status: UserStatus.ACTIVE } });
        if (activeSuperAdmins <= 1) throw new ValidationError('At least one active super-admin must remain');
      }
      return tx.user.update({
        where: { id: userId },
        data: { role },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    logger.info('User role updated', { userId, role });
    return user;
  },

  // Admin: Update user status
  async updateUserStatus(userId: string, status: UserStatus, actorUserId: string): Promise<UserSummary> {
    if (userId === actorUserId && status !== UserStatus.ACTIVE) {
      throw new AuthorizationError('You cannot deactivate your own account');
    }
    const user = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
      if (!current) throw new NotFoundError('User', userId);
      if (current.role === UserRole.SUPER_ADMIN && current.status === UserStatus.ACTIVE && status !== UserStatus.ACTIVE) {
        const activeSuperAdmins = await tx.user.count({ where: { role: UserRole.SUPER_ADMIN, status: UserStatus.ACTIVE } });
        if (activeSuperAdmins <= 1) throw new ValidationError('At least one active super-admin must remain');
      }
      const updated = await tx.user.update({
        where: { id: userId },
        data: {
          status,
          ...(status === UserStatus.ACTIVE ? {} : { tokenVersion: { increment: 1 } }),
        },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true },
      });
      // Account disablement also terminates existing sessions. If an admin
      // later restores the account, old access or refresh credentials stay revoked.
      if (status !== UserStatus.ACTIVE) {
        const now = new Date();
        await tx.session.updateMany({ where: { userId }, data: { expiresAt: now } });
        await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
        await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
      }
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    logger.info('User status updated', { userId, status });
    return user;
  },

  // Super Admin: Delete user (soft delete)
  async deleteUser(userId: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({ where: { id: userId }, select: { role: true, status: true } });
      if (!current) throw new NotFoundError('User', userId);
      if (current.role === UserRole.SUPER_ADMIN && current.status === UserStatus.ACTIVE) {
        const activeSuperAdmins = await tx.user.count({ where: { role: UserRole.SUPER_ADMIN, status: UserStatus.ACTIVE } });
        if (activeSuperAdmins <= 1) throw new ValidationError('At least one active super-admin must remain');
      }
      const now = new Date();
      await tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.INACTIVE,
          deletedAt: new Date(),
          email: `deleted_${Date.now()}_${userId}@deleted.local`,
          tokenVersion: { increment: 1 },
        },
      });
      await tx.session.updateMany({ where: { userId }, data: { expiresAt: now } });
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    logger.info('User deleted by admin', { userId });
  },
};
