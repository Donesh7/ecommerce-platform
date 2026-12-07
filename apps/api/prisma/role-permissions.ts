import { UserRole } from '@prisma/client';

export const permissionDefinitions = [
  // Products
  { name: 'product:create', description: 'Create products' },
  { name: 'product:read', description: 'Read products' },
  { name: 'product:update', description: 'Update products' },
  { name: 'product:delete', description: 'Delete products' },
  // Categories
  { name: 'category:create', description: 'Create categories' },
  { name: 'category:read', description: 'Read categories' },
  { name: 'category:update', description: 'Update categories' },
  { name: 'category:delete', description: 'Delete categories' },
  // Orders
  { name: 'order:create', description: 'Create orders' },
  { name: 'order:read', description: 'Read orders' },
  { name: 'order:update', description: 'Update orders' },
  { name: 'order:delete', description: 'Delete orders' },
  { name: 'order:refund', description: 'Process refunds' },
  // Users
  { name: 'user:create', description: 'Create users' },
  { name: 'user:read', description: 'Read users' },
  { name: 'user:update', description: 'Update users' },
  { name: 'user:delete', description: 'Delete users' },
  // Coupons
  { name: 'coupon:create', description: 'Create coupons' },
  { name: 'coupon:read', description: 'Read coupons' },
  { name: 'coupon:update', description: 'Update coupons' },
  { name: 'coupon:delete', description: 'Delete coupons' },
  // Analytics
  { name: 'analytics:read', description: 'Read analytics' },
  // Settings
  { name: 'settings:read', description: 'Read settings' },
  { name: 'settings:update', description: 'Update settings' },
  // Audit
  { name: 'audit:read', description: 'Read audit logs' },
] as const;

export const roleDescriptions: Record<UserRole, string> = {
  [UserRole.CUSTOMER]: 'Regular customer',
  [UserRole.ADMIN]: 'Administrator',
  [UserRole.SUPER_ADMIN]: 'Super administrator with full access',
};

export const rolePermissionNames: Record<UserRole, readonly string[]> = {
  [UserRole.CUSTOMER]: ['product:read', 'category:read', 'order:create', 'order:read'],
  [UserRole.ADMIN]: [
    'product:create', 'product:read', 'product:update', 'product:delete',
    'category:create', 'category:read', 'category:update', 'category:delete',
    'order:read', 'order:update', 'order:refund',
    'user:read', 'user:update',
    'coupon:create', 'coupon:read', 'coupon:update', 'coupon:delete',
    'analytics:read', 'settings:read', 'audit:read',
  ],
  [UserRole.SUPER_ADMIN]: permissionDefinitions.map(({ name }) => name),
};
