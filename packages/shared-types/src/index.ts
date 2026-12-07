// Shared TypeScript types for the e-commerce platform

// ============================================
// Common Types
// ============================================

export type UUID = string & { readonly __brand: unique symbol };
export type Email = string & { readonly __brand: unique symbol };
export type PhoneNumber = string & { readonly __brand: unique symbol };
export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | string;

export interface Money {
  amount: number;
  currency: CurrencyCode;
}

export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta?: {
    timestamp: string;
    requestId: string;
  };
}

// ============================================
// User & Authentication Types
// ============================================

export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  ADMIN = 'ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  SUSPENDED = 'SUSPENDED',
}

export interface User {
  id: UUID;
  email: Email;
  firstName: string;
  lastName: string;
  phone?: PhoneNumber;
  avatar?: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Session {
  id: UUID;
  userId: UUID;
  token: string;
  refreshToken: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface JWTPayload {
  sub: UUID;
  email: Email;
  role: UserRole;
  sessionId: UUID;
  iat: number;
  exp: number;
}

export interface RefreshTokenPayload {
  sub: UUID;
  sessionId: UUID;
  tokenVersion: number;
  iat: number;
  exp: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: 'Bearer';
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

export interface VerifyEmailInput {
  token: string;
}

// ============================================
// Address Types
// ============================================

export enum AddressType {
  SHIPPING = 'SHIPPING',
  BILLING = 'BILLING',
}

export interface Address {
  id: UUID;
  userId: UUID;
  type: AddressType;
  firstName: string;
  lastName: string;
  company?: string;
  street: string;
  street2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: PhoneNumber;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateAddressInput {
  type: AddressType;
  firstName: string;
  lastName: string;
  company?: string;
  street: string;
  street2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
  isDefault?: boolean;
}

export type UpdateAddressInput = Partial<CreateAddressInput>;

// ============================================
// Category Types
// ============================================

export interface Category {
  id: UUID;
  name: string;
  slug: string;
  description?: string;
  parentId?: UUID;
  image?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
  children?: Category[];
  productCount?: number;
}

export interface CreateCategoryInput {
  name: string;
  slug: string;
  description?: string;
  parentId?: UUID;
  image?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

// ============================================
// Product Types
// ============================================

export enum ProductStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  DISCONTINUED = 'DISCONTINUED',
}

export interface Product {
  id: UUID;
  sku: string;
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  price: number;
  compareAtPrice?: number;
  cost?: number;
  weight?: number;
  status: ProductStatus;
  categoryId: UUID;
  category?: Category;
  images: ProductImage[];
  inventory?: Inventory | ProductInventoryAvailability;
  averageRating?: number;
  reviewCount?: number;
  isFeatured: boolean;
  tags: string[];
  metaTitle?: string;
  metaDescription?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductImage {
  id: UUID;
  productId: UUID;
  url: string;
  altText?: string;
  sortOrder: number;
  isPrimary: boolean;
  createdAt: Date;
}

export interface Inventory {
  id: UUID;
  productId: UUID;
  quantity: number;
  reservedQuantity: number;
  lowStockThreshold: number;
  trackQuantity: boolean;
  allowBackorder: boolean;
  updatedAt: Date;
}

export interface ProductInventoryAvailability {
  availableQuantity: number;
  trackQuantity: boolean;
  allowBackorder: boolean;
}

export interface CreateProductInput {
  sku: string;
  name: string;
  slug: string;
  description?: string;
  shortDescription?: string;
  price: number;
  compareAtPrice?: number;
  cost?: number;
  weight?: number;
  categoryId: UUID;
  status?: ProductStatus;
  isFeatured?: boolean;
  tags?: string[];
  metaTitle?: string;
  metaDescription?: string;
  inventory?: {
    quantity: number;
    lowStockThreshold?: number;
    trackQuantity?: boolean;
    allowBackorder?: boolean;
  };
  images?: Array<{
    url: string;
    altText?: string;
    sortOrder?: number;
    isPrimary?: boolean;
  }>;
}

export type UpdateProductInput = Partial<CreateProductInput>;

export interface ProductFilters {
  categoryId?: UUID;
  status?: ProductStatus;
  isFeatured?: boolean;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  tags?: string[];
  inStock?: boolean;
}

export interface ProductSortOptions {
  field: 'name' | 'price' | 'createdAt' | 'updatedAt' | 'averageRating' | 'reviewCount';
  order: 'asc' | 'desc';
}

// ============================================
// Cart Types
// ============================================

export interface Cart {
  id: UUID;
  userId?: UUID;
  sessionId?: string;
  items: CartItem[];
  subtotal: number;
  itemCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CartItem {
  id: UUID;
  cartId: UUID;
  productId: UUID;
  product: Product;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AddToCartInput {
  productId: UUID;
  quantity: number;
}

export interface UpdateCartItemInput {
  quantity: number;
}

// ============================================
// Coupon Types
// ============================================

export enum CouponType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED_AMOUNT = 'FIXED_AMOUNT',
  FREE_SHIPPING = 'FREE_SHIPPING',
}

export interface Coupon {
  id: UUID;
  code: string;
  type: CouponType;
  value: number;
  description?: string;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  usageCount: number;
  userUsageLimit?: number;
  startsAt: Date;
  expiresAt: Date;
  isActive: boolean;
  applicableCategories?: UUID[];
  applicableProducts?: UUID[];
  excludedCategories?: UUID[];
  excludedProducts?: UUID[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCouponInput {
  code: string;
  type: CouponType;
  value: number;
  description?: string;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  userUsageLimit?: number;
  startsAt: Date;
  expiresAt: Date;
  isActive?: boolean;
  applicableCategories?: UUID[];
  applicableProducts?: UUID[];
  excludedCategories?: UUID[];
  excludedProducts?: UUID[];
}

export interface ApplyCouponInput {
  code: string;
}

export interface CouponValidationResult {
  valid: boolean;
  coupon?: Coupon;
  discountAmount: number;
  error?: string;
}

// ============================================
// Order Types
// ============================================

export enum OrderStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  PROCESSING = 'PROCESSING',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  AUTHORIZED = 'AUTHORIZED',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
  PARTIALLY_REFUNDED = 'PARTIALLY_REFUNDED',
  VOIDED = 'VOIDED',
}

export interface Order {
  id: UUID;
  orderNumber: string;
  userId: UUID;
  user?: User;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  taxAmount: number;
  shippingAmount: number;
  discountAmount: number;
  total: number;
  currency: CurrencyCode;
  shippingAddress: AddressSnapshot;
  billingAddress: AddressSnapshot;
  items: OrderItem[];
  payments: Payment[];
  notes?: string;
  cancelledAt?: Date;
  cancelledReason?: string;
  shippedAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AddressSnapshot {
  firstName: string;
  lastName: string;
  company?: string;
  street: string;
  street2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface OrderItem {
  id: UUID;
  orderId: UUID;
  productId: UUID;
  productName: string;
  productSku: string;
  productSnapshot: ProductSnapshot;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  taxAmount: number;
  discountAmount: number;
  createdAt: Date;
}

export interface ProductSnapshot {
  name: string;
  sku: string;
  description?: string;
  images: Array<{ url: string; altText?: string }>;
  attributes: Record<string, unknown>;
}

export interface CreateOrderInput {
  shippingAddressId: UUID;
  billingAddressId?: UUID;
  couponCode?: string;
  notes?: string;
}

export interface OrderStatusTransition {
  from: OrderStatus;
  to: OrderStatus;
  allowed: boolean;
  requiredRole?: UserRole;
}

// ============================================
// Payment Types
// ============================================

export enum PaymentProvider {
  RAZORPAY = 'RAZORPAY',
  MOCK = 'MOCK',
  STRIPE = 'STRIPE',
}

export interface Payment {
  id: UUID;
  orderId: UUID;
  provider: PaymentProvider;
  providerPaymentId?: string;
  amount: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  method?: string;
  metadata: Record<string, unknown>;
  refunds: Refund[];
  createdAt: Date;
  updatedAt: Date;
  capturedAt?: Date;
}

export interface Refund {
  id: UUID;
  paymentId: UUID;
  orderId: UUID;
  amount: number;
  reason: string;
  status: RefundStatus;
  providerRefundId?: string;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export enum RefundStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface CreatePaymentInput {
  orderId: UUID;
  provider: PaymentProvider;
}

export interface PaymentIntent {
  id: string;
  clientSecret?: string;
  amount: number;
  currency: CurrencyCode;
  status: string;
  nextAction?: {
    type: 'redirect';
    url: string;
  };
}

export interface WebhookEvent {
  id: string;
  type: string;
  provider: PaymentProvider;
  payload: Record<string, unknown>;
  signature: string;
  receivedAt: Date;
  processed: boolean;
  processedAt?: Date;
}

// ============================================
// Review Types
// ============================================

export interface Review {
  id: UUID;
  productId: UUID;
  userId: UUID;
  user?: User;
  orderId?: UUID;
  rating: number;
  title?: string;
  comment?: string;
  isApproved: boolean;
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  images: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReviewInput {
  productId: UUID;
  orderId?: UUID;
  rating: number;
  title?: string;
  comment?: string;
  images?: string[];
}

// ============================================
// Wishlist Types
// ============================================

export interface WishlistItem {
  id: UUID;
  userId: UUID;
  productId: UUID;
  product?: Product;
  createdAt: Date;
}

// ============================================
// Notification Types
// ============================================

export enum NotificationType {
  ORDER_CONFIRMED = 'ORDER_CONFIRMED',
  ORDER_SHIPPED = 'ORDER_SHIPPED',
  ORDER_DELIVERED = 'ORDER_DELIVERED',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  PAYMENT_SUCCESS = 'PAYMENT_SUCCESS',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  REFUND_PROCESSED = 'REFUND_PROCESSED',
  LOW_STOCK = 'LOW_STOCK',
  BACK_IN_STOCK = 'BACK_IN_STOCK',
  PRICE_DROP = 'PRICE_DROP',
  REVIEW_REQUEST = 'REVIEW_REQUEST',
  ACCOUNT_SECURITY = 'ACCOUNT_SECURITY',
  PROMOTIONAL = 'PROMOTIONAL',
}

export interface Notification {
  id: UUID;
  userId: UUID;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

// ============================================
// Audit Log Types
// ============================================

export interface AuditLog {
  id: UUID;
  userId?: UUID;
  action: string;
  entity: string;
  entityId: UUID;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

// ============================================
// Analytics Types
// ============================================

export interface SalesReport {
  period: 'day' | 'week' | 'month' | 'year';
  startDate: Date;
  endDate: Date;
  totalOrders: number;
  totalRevenue: number;
  averageOrderValue: number;
  totalItemsSold: number;
  topProducts: Array<{
    productId: UUID;
    name: string;
    quantity: number;
    revenue: number;
  }>;
  topCategories: Array<{
    categoryId: UUID;
    name: string;
    revenue: number;
  }>;
  ordersByStatus: Record<OrderStatus, number>;
  revenueByDay: Array<{
    date: string;
    revenue: number;
    orders: number;
  }>;
}

export interface InventoryReport {
  lowStockProducts: Array<{
    productId: UUID;
    name: string;
    sku: string;
    currentStock: number;
    threshold: number;
  }>;
  outOfStockProducts: Array<{
    productId: UUID;
    name: string;
    sku: string;
  }>;
  totalProducts: number;
  totalVariants: number;
  totalInventoryValue: number;
}

// ============================================
// Error Types
// ============================================

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 500,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION_ERROR', message, 400, details);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication required') {
    super('AUTHENTICATION_ERROR', message, 401);
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string = 'Insufficient permissions') {
    super('AUTHORIZATION_ERROR', message, 403);
    this.name = 'AuthorizationError';
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super('NOT_FOUND', `${resource}${id ? ` with id ${id}` : ''} not found`, 404);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super('CONFLICT', message, 409);
    this.name = 'ConflictError';
  }
}

export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests') {
    super('RATE_LIMIT_EXCEEDED', message, 429);
    this.name = 'RateLimitError';
  }
}
