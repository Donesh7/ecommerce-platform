// Zod validation schemas for the e-commerce platform

import { z } from 'zod';

// ============================================
// Helper Validators
// ============================================

export const uuidSchema = z.string().uuid({ message: 'Invalid UUID format' });
const httpUrlSchema = z.string().url().refine((value) => {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}, { message: 'URL must use HTTP or HTTPS' });
const queryBooleanSchema = z.preprocess(
  value => value === 'true' ? true : value === 'false' ? false : value,
  z.boolean()
);

export const emailSchema = z.string().email({ message: 'Invalid email format' }).toLowerCase();

export const phoneSchema = z.string().regex(/^\+?[1-9]\d{1,14}$/, { message: 'Invalid phone number format' });

export const passwordSchema = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters' })
  .max(128, { message: 'Password must not exceed 128 characters' })
  .regex(/[A-Z]/, { message: 'Password must contain at least one uppercase letter' })
  .regex(/[a-z]/, { message: 'Password must contain at least one lowercase letter' })
  .regex(/[0-9]/, { message: 'Password must contain at least one number' })
  .regex(/[^A-Za-z0-9]/, { message: 'Password must contain at least one special character' });

export const slugSchema = z
  .string()
  .min(1, { message: 'Slug is required' })
  .max(100, { message: 'Slug must not exceed 100 characters' })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'Slug must be lowercase alphanumeric with hyphens' });

export const moneySchema = z.object({
  amount: z.number().positive({ message: 'Amount must be positive' }).max(99999999.99),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR'] as const),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const dateRangeSchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
}).refine(
  (data) => !data.startDate || !data.endDate || data.startDate <= data.endDate,
  { message: 'Start date must be before end date' }
);

// ============================================
// Auth Validators
// ============================================

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().min(1, { message: 'First name is required' }).max(50),
  lastName: z.string().min(1, { message: 'Last name is required' }).max(50),
  phone: z.string()
    .trim()
    .transform(value => value.replace(/[\s().-]/g, ''))
    .pipe(z.string().regex(/^\+?[1-9]\d{7,14}$/, { message: 'Enter a valid phone number with country code' })),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: 'Password is required' }),
  rememberMe: z.boolean().optional(),
});

export const googleAuthSchema = z.object({
  credential: z.string().min(1, { message: 'Google credential is required' }).max(5000),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, { message: 'Current password is required' }),
  newPassword: passwordSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, { message: 'Reset token is required' }),
  password: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i, { message: 'Invalid verification token' }),
});

export const resendEmailVerificationSchema = z.object({
  email: emailSchema,
});

export const chatRequestSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(2000),
  })).min(1).max(12).superRefine((messages, context) => {
    if (messages.at(-1)?.role !== 'user') {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'The latest chat message must be from the user' });
    }
    if (messages.reduce((total, message) => total + message.content.length, 0) > 10000) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'Chat history is too long' });
    }
  }),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).optional(),
}).strict().optional().transform((data) => data ?? {});

// ============================================
// User Validators
// ============================================

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  phone: phoneSchema.optional().nullable(),
  avatar: httpUrlSchema.optional().nullable(),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'] as const),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED'] as const),
});

// ============================================
// Address Validators
// ============================================

const addressBaseSchema = z.object({
  type: z.enum(['SHIPPING', 'BILLING'] as const),
  firstName: z.string().min(1, { message: 'First name is required' }).max(50),
  lastName: z.string().min(1, { message: 'Last name is required' }).max(50),
  company: z.string().max(100).optional(),
  street: z.string().min(1, { message: 'Street address is required' }).max(200),
  street2: z.string().max(200).optional(),
  city: z.string().min(1, { message: 'City is required' }).max(100),
  state: z.string().min(1, { message: 'State/Province is required' }).max(100),
  postalCode: z.string().min(1, { message: 'Postal code is required' }).max(20),
  country: z.string().min(1, { message: 'Country is required' }).max(100),
  phone: phoneSchema.optional(),
  isDefault: z.boolean().optional(),
});

export const createAddressSchema = addressBaseSchema;

export const updateAddressSchema = addressBaseSchema.partial();

// ============================================
// Category Validators
// ============================================

export const createCategorySchema = z.object({
  name: z.string().min(1, { message: 'Name is required' }).max(100),
  slug: slugSchema,
  description: z.string().max(500).optional(),
  parentId: uuidSchema.optional(),
  image: httpUrlSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

export const categoryFiltersSchema = z.object({
  parentId: uuidSchema.optional(),
  isActive: queryBooleanSchema.optional(),
  search: z.string().optional(),
}).merge(paginationSchema);

export const categoryProductFiltersSchema = paginationSchema.extend({
  sortBy: z.enum(['name', 'price', 'createdAt', 'updatedAt'] as const).optional(),
});

// ============================================
// Product Validators
// ============================================

const productImageSchema = z.object({
  url: httpUrlSchema,
  altText: z.string().max(200).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isPrimary: z.boolean().optional(),
});

export const productInventorySchema = z.object({
  quantity: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(10),
  trackQuantity: z.boolean().default(true),
  allowBackorder: z.boolean().default(false),
});

export const updateInventorySchema = productInventorySchema.partial().strict();

export const createProductSchema = z.object({
  sku: z.string().min(1, { message: 'SKU is required' }).max(50).regex(/^[A-Z0-9-_]+$/),
  name: z.string().min(1, { message: 'Name is required' }).max(200),
  slug: slugSchema,
  description: z.string().max(5000).optional(),
  shortDescription: z.string().max(500).optional(),
  price: z.number().positive({ message: 'Price must be positive' }).max(999999.99),
  compareAtPrice: z.number().positive().max(999999.99).optional(),
  cost: z.number().min(0).max(999999.99).optional(),
  weight: z.number().min(0).optional(),
  categoryId: uuidSchema,
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'OUT_OF_STOCK', 'DISCONTINUED'] as const).optional(),
  isFeatured: z.boolean().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  metaTitle: z.string().max(100).optional(),
  metaDescription: z.string().max(300).optional(),
  inventory: productInventorySchema.optional(),
  images: z.array(productImageSchema).max(10).optional(),
});

export const updateProductSchema = createProductSchema.partial().omit({ sku: true });

export const productFiltersSchema = paginationSchema.extend({
  categoryId: uuidSchema.optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'OUT_OF_STOCK', 'DISCONTINUED'] as const).optional(),
  isFeatured: queryBooleanSchema.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  search: z.string().trim().max(100).optional(),
  tags: z.union([
    z.array(z.string().trim().min(1).max(50)).max(20),
    z.string().trim().min(1).max(50),
  ]).optional(),
  inStock: queryBooleanSchema.optional(),
  sortBy: z.enum(['name', 'price', 'createdAt', 'updatedAt', 'reviews'] as const).optional(),
});

export const productSortSchema = z.object({
  field: z.enum(['name', 'price', 'createdAt', 'updatedAt', 'reviews'] as const),
  order: z.enum(['asc', 'desc'] as const),
});

// ============================================
// Cart Validators
// ============================================

export const addToCartSchema = z.object({
  productId: uuidSchema,
  quantity: z.number().int().positive({ message: 'Quantity must be positive' }).max(99),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(99),
});

// ============================================
// Coupon Validators
// ============================================

// Use partial with the base schema shape (without refine)
const createCouponBaseSchema = z.object({
  code: z.string().min(3).max(30).regex(/^[A-Z0-9-_]+$/).toUpperCase(),
  type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING'] as const),
  value: z.number().min(0, { message: 'Value cannot be negative' }),
  description: z.string().max(500).optional(),
  minOrderAmount: z.number().min(0).optional(),
  maxDiscountAmount: z.number().min(0).optional(),
  usageLimit: z.number().int().positive().optional(),
  userUsageLimit: z.number().int().positive().optional(),
  startsAt: z.coerce.date(),
  expiresAt: z.coerce.date(),
  isActive: z.boolean().optional(),
  applicableCategories: z.array(uuidSchema).optional(),
  applicableProducts: z.array(uuidSchema).optional(),
  excludedCategories: z.array(uuidSchema).optional(),
  excludedProducts: z.array(uuidSchema).optional(),
});

const validateCouponValues = (data: { type?: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING'; value?: number; startsAt?: Date; expiresAt?: Date }, ctx: z.RefinementCtx) => {
  if (data.type && data.value !== undefined) {
    if (data.type === 'FREE_SHIPPING' && data.value !== 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: 'Free-shipping coupons must have a value of 0.' });
    }
    if (data.type !== 'FREE_SHIPPING' && data.value <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: 'Value must be positive for percentage and fixed-amount coupons.' });
    }
  }
  if (data.startsAt && data.expiresAt && data.startsAt >= data.expiresAt) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expiresAt'], message: 'Start date must be before end date.' });
  }
};

export const createCouponSchema = createCouponBaseSchema.superRefine(validateCouponValues);
export const updateCouponSchema = createCouponBaseSchema.partial().superRefine(validateCouponValues);

export const applyCouponSchema = z.object({
  code: z.string().trim().min(1, { message: 'Coupon code is required' }).max(30).toUpperCase(),
}).strict();

// ============================================
// Order Validators
// ============================================

export const createOrderSchema = z.object({
  shippingAddressId: uuidSchema,
  billingAddressId: uuidSchema.optional(),
  couponCode: z.string().max(30).optional(),
  productId: uuidSchema.optional(),
  quantity: z.number().int().positive().max(99).optional(),
  notes: z.string().max(1000).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED',
    'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'
  ] as const),
  notes: z.string().max(1000).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().min(1, { message: 'Cancellation reason is required' }).max(500),
});

export const orderFiltersSchema = z.object({
  status: z.enum([
    'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED',
    'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'
  ] as const).optional(),
  paymentStatus: z.enum([
    'PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'VOIDED'
  ] as const).optional(),
  userId: uuidSchema.optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
}).merge(paginationSchema);

// ============================================
// Payment Validators
// ============================================

export const createPaymentSchema = z.object({
  orderId: uuidSchema,
  provider: z.literal('MOCK'),
}).strict();

export const verifyPaymentSchema = z.object({
  provider: z.literal('MOCK'),
  paymentId: z.string().min(1),
  orderId: uuidSchema,
  signature: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  internalPaymentId: uuidSchema.optional(),
}).strict();

export const mockPaymentActionSchema = z.object({
  orderId: uuidSchema,
  paymentId: uuidSchema.optional(),
}).strict();

// ============================================
// Refund Validators
// ============================================

export const createRefundSchema = z.object({
  paymentId: uuidSchema,
  amount: z.number().positive({ message: 'Refund amount must be positive' }),
  reason: z.string().min(1, { message: 'Refund reason is required' }).max(500),
});

export const updateRefundSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'PROCESSING', 'COMPLETED', 'FAILED'] as const),
  providerRefundId: z.string().optional(),
});

// ============================================
// Review Validators
// ============================================

export const createReviewSchema = z.object({
  productId: uuidSchema,
  orderId: uuidSchema.optional(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(100).optional(),
  comment: z.string().max(2000).optional(),
  images: z.array(httpUrlSchema).max(5).optional(),
});

export const moderateReviewSchema = z.object({
  isApproved: z.boolean(),
});

// ============================================
// Notification Validators
// ============================================

export const createNotificationSchema = z.object({
  userId: uuidSchema,
  type: z.enum([
    'ORDER_CONFIRMED', 'ORDER_SHIPPED', 'ORDER_DELIVERED', 'ORDER_CANCELLED',
    'PAYMENT_SUCCESS', 'PAYMENT_FAILED', 'REFUND_PROCESSED', 'LOW_STOCK',
    'BACK_IN_STOCK', 'PRICE_DROP', 'REVIEW_REQUEST', 'ACCOUNT_SECURITY', 'PROMOTIONAL'
  ] as const),
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(1000),
  data: z.record(z.string(), z.unknown()).optional(),
});

// ============================================
// Search Validators
// ============================================

export const searchProductsSchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: uuidSchema.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: queryBooleanSchema.optional(),
  tags: z.union([z.array(z.string().trim().min(1).max(50)).max(20), z.string().trim().min(1).max(50)]).optional(),
  sortBy: z.enum(['relevance', 'price', 'newest', 'rating', 'popularity'] as const).optional(),
  sortOrder: z.enum(['asc', 'desc'] as const).optional(),
});

export const featuredProductsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(10),
});

export const relatedProductsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(20).default(4),
});

export const userNotificationsQuerySchema = paginationSchema.extend({
  unreadOnly: queryBooleanSchema.optional(),
});

export const paymentFiltersSchema = paginationSchema.extend({
  status: z.enum(['PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'VOIDED'] as const).optional(),
});

export const adminPaymentFiltersSchema = paymentFiltersSchema.extend({
  provider: z.enum(['RAZORPAY', 'MOCK', 'STRIPE'] as const).optional(),
});

// ============================================
// Admin Validators
// ============================================

export const adminUserFiltersSchema = z.object({
  role: z.enum(['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'] as const).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED'] as const).optional(),
  search: z.string().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
}).merge(paginationSchema);

export const bulkActionSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(100),
  action: z.string(),
});

// ============================================
// Type Exports (inferred from schemas)
// ============================================

export type RegisterInput = z.infer<typeof registerSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendEmailVerificationInput = z.infer<typeof resendEmailVerificationSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductFilters = z.infer<typeof productFiltersSchema>;

export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type ApplyCouponInput = z.infer<typeof applyCouponSchema>;

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type OrderFilters = z.infer<typeof orderFiltersSchema>;

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;

export type CreateRefundInput = z.infer<typeof createRefundSchema>;
export type UpdateRefundInput = z.infer<typeof updateRefundSchema>;

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;

export type SearchProductsInput = z.infer<typeof searchProductsSchema>;
