// Database Seed Script
// Run with: pnpm db:seed

import 'dotenv/config';
import { PrismaClient, UserRole, UserStatus, ProductStatus, OrderStatus, PaymentStatus, PaymentProvider, CouponType, AddressType, NotificationType } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import { v4 as uuidv4 } from 'uuid';
import { permissionDefinitions, roleDescriptions, rolePermissionNames } from './role-permissions';

const prisma = new PrismaClient();

function requireSafeLocalSeedConfiguration() {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error('The full demo seed is allowed only with NODE_ENV=development.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL must point to local ecommerce for the full demo seed.');
  const database = new URL(databaseUrl);
  if (!['localhost', '127.0.0.1', '::1'].includes(database.hostname) || database.pathname !== '/ecommerce') {
    throw new Error('Refusing full demo seed: DATABASE_URL must point to the local ecommerce database.');
  }

  for (const key of ['DEMO_SUPER_ADMIN_PASSWORD', 'DEMO_ADMIN_PASSWORD']) {
    if (!process.env[key] || process.env[key]!.length < 16) {
      throw new Error(`${key} must be set to a unique password of at least 16 characters in apps/api/.env.`);
    }
  }
}

async function main() {
  requireSafeLocalSeedConfiguration();
  console.log('🌱 Starting database seed...');

  // ============================================
  // Clean existing data (in development only)
  // ============================================
  if (process.env.NODE_ENV === 'development') {
    console.log('🧹 Cleaning existing data...');
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.wishlist.deleteMany();
    await prisma.review.deleteMany();
    await prisma.refund.deleteMany();
    await prisma.payment.deleteMany();
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    await prisma.couponUsage.deleteMany();
    await prisma.couponExcludedProduct.deleteMany();
    await prisma.couponExcludedCategory.deleteMany();
    await prisma.couponProduct.deleteMany();
    await prisma.couponCategory.deleteMany();
    await prisma.coupon.deleteMany();
    await prisma.cartItem.deleteMany();
    await prisma.cart.deleteMany();
    await prisma.inventory.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.product.deleteMany();
    await prisma.category.deleteMany();
    await prisma.address.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.userRoleRelation.deleteMany();
    await prisma.rolePermission.deleteMany();
    await prisma.permission.deleteMany();
    await prisma.role.deleteMany();
    await prisma.user.deleteMany();
    await prisma.setting.deleteMany();
    console.log('✅ Cleanup complete');
  }

  // ============================================
  // Create Roles & Permissions
  // ============================================
  console.log('👤 Creating roles and permissions...');

  // Create all permissions first
  for (const perm of permissionDefinitions) {
    await prisma.permission.upsert({
      where: { name: perm.name },
      update: perm,
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();

  // Create roles first (without permissions)
  const customerRole = await prisma.role.upsert({
    where: { name: 'CUSTOMER' },
    update: {},
    create: {
      name: 'CUSTOMER',
      description: roleDescriptions[UserRole.CUSTOMER],
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: {
      name: 'ADMIN',
      description: roleDescriptions[UserRole.ADMIN],
    },
  });

  const superAdminRole = await prisma.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: {
      name: 'SUPER_ADMIN',
      description: roleDescriptions[UserRole.SUPER_ADMIN],
    },
  });

  // Now create role-permission relations
  const customerPerms = allPermissions.filter(p => rolePermissionNames[UserRole.CUSTOMER].includes(p.name));
  const adminPerms = allPermissions.filter(p => rolePermissionNames[UserRole.ADMIN].includes(p.name));
  const superAdminPerms = allPermissions.filter(p => rolePermissionNames[UserRole.SUPER_ADMIN].includes(p.name));

  // Create role-permission relations
  for (const perm of customerPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: customerRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: customerRole.id, permissionId: perm.id },
    });
  }

  for (const perm of adminPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  for (const perm of superAdminPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id },
    });
  }

  console.log('✅ Roles and permissions created');

  // ============================================
  // Create Super Admin User
  // ============================================
  console.log('👤 Creating super admin user...');

  const superAdminPassword = await hash(process.env.DEMO_SUPER_ADMIN_PASSWORD!, {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const superAdmin = await prisma.user.upsert({
    where: { email: process.env.DEMO_SUPER_ADMIN_EMAIL || 'admin@ecommerce.com' },
    update: {},
    create: {
      email: process.env.DEMO_SUPER_ADMIN_EMAIL || 'admin@ecommerce.com',
      passwordHash: superAdminPassword,
      firstName: 'Super',
      lastName: 'Admin',
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.userRoleRelation.create({
    data: {
      userId: superAdmin.id,
      roleId: superAdminRole.id,
    },
  });

  console.log(`✅ Super admin created: ${process.env.DEMO_SUPER_ADMIN_EMAIL || 'admin@ecommerce.com'}`);

  // ============================================
  // Create Admin User
  // ============================================
  console.log('👤 Creating admin user...');

  const adminPassword = await hash(process.env.DEMO_ADMIN_PASSWORD!, {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const admin = await prisma.user.upsert({
    where: { email: process.env.DEMO_ADMIN_EMAIL || 'manager@ecommerce.com' },
    update: {},
    create: {
      email: process.env.DEMO_ADMIN_EMAIL || 'manager@ecommerce.com',
      passwordHash: adminPassword,
      firstName: 'Store',
      lastName: 'Manager',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.userRoleRelation.create({
    data: {
      userId: admin.id,
      roleId: adminRole.id,
    },
  });

  console.log(`✅ Admin created: ${process.env.DEMO_ADMIN_EMAIL || 'manager@ecommerce.com'}`);

  // ============================================
  // Create Test Customers
  // ============================================
  console.log('👤 Creating test customers...');

  const customerPassword = await hash('Customer123!', {
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  const customers = [
    { email: 'john@example.com', firstName: 'John', lastName: 'Doe', phone: '+1234567890' },
    { email: 'jane@example.com', firstName: 'Jane', lastName: 'Smith', phone: '+1234567891' },
    { email: 'bob@example.com', firstName: 'Bob', lastName: 'Wilson', phone: '+1234567892' },
  ];

  for (const c of customers) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: {
        ...c,
        passwordHash: customerPassword,
        role: UserRole.CUSTOMER,
        status: UserStatus.ACTIVE,
        emailVerified: true,
      },
    });

    await prisma.userRoleRelation.create({
      data: {
        userId: user.id,
        roleId: customerRole.id,
      },
    });
  }

  console.log('✅ Test customers created (password: Customer123!)');

  // ============================================
  // Create Categories
  // ============================================
  console.log('📦 Creating categories...');

  const categories = [
    { name: 'Electronics', slug: 'electronics', description: 'Electronic devices and gadgets', sortOrder: 1 },
    { name: 'Clothing', slug: 'clothing', description: 'Apparel and fashion', sortOrder: 2 },
    { name: 'Home & Garden', slug: 'home-garden', description: 'Home decor and garden supplies', sortOrder: 3 },
    { name: 'Sports & Outdoors', slug: 'sports-outdoors', description: 'Sports equipment and outdoor gear', sortOrder: 4 },
    { name: 'Books', slug: 'books', description: 'Books and publications', sortOrder: 5 },
  ];

  const createdCategories: Record<string, any> = {};

  for (const cat of categories) {
    const created = await prisma.category.create({
      data: cat,
    });
    createdCategories[cat.slug] = created;
  }

  // Subcategories
  const subcategories = [
    { name: 'Smartphones', slug: 'smartphones', description: 'Mobile phones', parentId: createdCategories.electronics.id, sortOrder: 1 },
    { name: 'Laptops', slug: 'laptops', description: 'Portable computers', parentId: createdCategories.electronics.id, sortOrder: 2 },
    { name: 'Headphones', slug: 'headphones', description: 'Audio equipment', parentId: createdCategories.electronics.id, sortOrder: 3 },
    { name: 'Men\'s Clothing', slug: 'mens-clothing', description: 'Men\'s apparel', parentId: createdCategories.clothing.id, sortOrder: 1 },
    { name: 'Women\'s Clothing', slug: 'womens-clothing', description: 'Women\'s apparel', parentId: createdCategories.clothing.id, sortOrder: 2 },
    { name: 'Kitchen', slug: 'kitchen', description: 'Kitchen appliances', parentId: createdCategories['home-garden'].id, sortOrder: 1 },
    { name: 'Furniture', slug: 'furniture', description: 'Home furniture', parentId: createdCategories['home-garden'].id, sortOrder: 2 },
  ];

  for (const cat of subcategories) {
    await prisma.category.create({ data: cat });
  }

  console.log('✅ Categories created');

  // ============================================
  // Create Products
  // ============================================
  console.log('📦 Creating products...');

  const products = [
    {
      sku: 'PHN-001',
      name: 'iPhone 15 Pro',
      slug: 'iphone-15-pro',
      description: 'The latest iPhone with A17 Pro chip, titanium design, and advanced camera system.',
      shortDescription: 'Apple\'s flagship smartphone with titanium design',
      price: 999.00,
      compareAtPrice: 1099.00,
      cost: 650.00,
      weight: 0.187,
      categoryId: createdCategories.electronics.id,
      status: ProductStatus.ACTIVE,
      isFeatured: true,
      tags: ['apple', 'smartphone', 'flagship', '5g'],
      inventory: { quantity: 50, lowStockThreshold: 5, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800', altText: 'iPhone 15 Pro front', sortOrder: 0, isPrimary: true },
        { url: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=800', altText: 'iPhone 15 Pro back', sortOrder: 1, isPrimary: false },
      ],
    },
    {
      sku: 'PHN-002',
      name: 'Samsung Galaxy S24 Ultra',
      slug: 'samsung-galaxy-s24-ultra',
      description: 'Samsung\'s premium Android phone with S Pen, 200MP camera, and AI features.',
      shortDescription: 'Samsung\'s ultimate Android flagship',
      price: 1199.00,
      compareAtPrice: 1299.00,
      cost: 780.00,
      weight: 0.232,
      categoryId: createdCategories.electronics.id,
      status: ProductStatus.ACTIVE,
      isFeatured: true,
      tags: ['samsung', 'smartphone', 'android', 'spen'],
      inventory: { quantity: 40, lowStockThreshold: 5, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800', altText: 'Galaxy S24 Ultra', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'LAP-001',
      name: 'MacBook Pro 16" M3 Max',
      slug: 'macbook-pro-16-m3-max',
      description: 'Apple\'s most powerful laptop with M3 Max chip, 36GB unified memory, and 1TB SSD.',
      shortDescription: 'Ultimate pro laptop for creators',
      price: 3499.00,
      compareAtPrice: 3799.00,
      cost: 2400.00,
      weight: 2.16,
      categoryId: createdCategories.electronics.id,
      status: ProductStatus.ACTIVE,
      isFeatured: true,
      tags: ['apple', 'laptop', 'm3', 'creator'],
      inventory: { quantity: 15, lowStockThreshold: 3, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800', altText: 'MacBook Pro 16', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'LAP-002',
      name: 'Dell XPS 15',
      slug: 'dell-xps-15',
      description: 'Premium Windows laptop with 13th Gen Intel Core, 32GB RAM, and 1TB SSD.',
      shortDescription: 'High-performance Windows ultrabook',
      price: 1899.00,
      compareAtPrice: 2099.00,
      cost: 1300.00,
      weight: 1.84,
      categoryId: createdCategories.electronics.id,
      status: ProductStatus.ACTIVE,
      isFeatured: false,
      tags: ['dell', 'laptop', 'windows', 'xps'],
      inventory: { quantity: 25, lowStockThreshold: 5, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=800', altText: 'Dell XPS 15', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'AUD-001',
      name: 'Sony WH-1000XM5',
      slug: 'sony-wh-1000xm5',
      description: 'Industry-leading noise canceling headphones with 30-hour battery life.',
      shortDescription: 'Best-in-class noise canceling headphones',
      price: 399.00,
      compareAtPrice: 449.00,
      cost: 250.00,
      weight: 0.25,
      categoryId: createdCategories.electronics.id,
      status: ProductStatus.ACTIVE,
      isFeatured: true,
      tags: ['sony', 'headphones', 'noise-canceling', 'wireless'],
      inventory: { quantity: 60, lowStockThreshold: 10, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800', altText: 'Sony WH-1000XM5', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'CLT-001',
      name: 'Classic Cotton T-Shirt',
      slug: 'classic-cotton-t-shirt',
      description: 'Premium 100% organic cotton t-shirt, pre-shrunk and garment-dyed.',
      shortDescription: 'Everyday essential t-shirt',
      price: 29.00,
      compareAtPrice: 39.00,
      cost: 12.00,
      weight: 0.15,
      categoryId: createdCategories.clothing.id,
      status: ProductStatus.ACTIVE,
      isFeatured: false,
      tags: ['cotton', 'organic', 'basic', 'unisex'],
      inventory: { quantity: 200, lowStockThreshold: 20, trackQuantity: true, allowBackorder: true },
      images: [
        { url: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800', altText: 'Classic Cotton T-Shirt', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'CLT-002',
      name: 'Slim Fit Jeans',
      slug: 'slim-fit-jeans',
      description: 'Modern slim fit jeans with stretch comfort, made from premium denim.',
      shortDescription: 'Versatile slim fit denim jeans',
      price: 79.00,
      compareAtPrice: 99.00,
      cost: 35.00,
      weight: 0.45,
      categoryId: createdCategories.clothing.id,
      status: ProductStatus.ACTIVE,
      isFeatured: false,
      tags: ['denim', 'jeans', 'slim-fit', 'stretch'],
      inventory: { quantity: 150, lowStockThreshold: 15, trackQuantity: true, allowBackorder: true },
      images: [
        { url: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=800', altText: 'Slim Fit Jeans', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'HOM-001',
      name: 'Smart Coffee Maker',
      slug: 'smart-coffee-maker',
      description: 'WiFi-enabled coffee maker with app control, scheduling, and custom brew strength.',
      shortDescription: 'App-controlled smart coffee machine',
      price: 149.00,
      compareAtPrice: 199.00,
      cost: 85.00,
      weight: 2.5,
      categoryId: createdCategories['home-garden'].id,
      status: ProductStatus.ACTIVE,
      isFeatured: true,
      tags: ['smart-home', 'kitchen', 'coffee', 'wifi'],
      inventory: { quantity: 30, lowStockThreshold: 5, trackQuantity: true, allowBackorder: false },
      images: [
        { url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800', altText: 'Smart Coffee Maker', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'SPT-001',
      name: 'Yoga Mat Premium',
      slug: 'yoga-mat-premium',
      description: 'Extra thick, non-slip yoga mat with alignment lines and carrying strap.',
      shortDescription: 'Professional grade yoga mat',
      price: 49.00,
      compareAtPrice: 69.00,
      cost: 22.00,
      weight: 1.2,
      categoryId: createdCategories['sports-outdoors'].id,
      status: ProductStatus.ACTIVE,
      isFeatured: false,
      tags: ['yoga', 'fitness', 'exercise', 'non-slip'],
      inventory: { quantity: 80, lowStockThreshold: 10, trackQuantity: true, allowBackorder: true },
      images: [
        { url: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=800', altText: 'Yoga Mat Premium', sortOrder: 0, isPrimary: true },
      ],
    },
    {
      sku: 'BOK-001',
      name: 'Atomic Habits',
      slug: 'atomic-habits',
      description: 'An Easy & Proven Way to Build Good Habits & Break Bad Ones by James Clear.',
      shortDescription: 'Bestselling book on habit formation',
      price: 18.00,
      compareAtPrice: 24.00,
      cost: 8.00,
      weight: 0.3,
      categoryId: createdCategories.books.id,
      status: ProductStatus.ACTIVE,
      isFeatured: false,
      tags: ['self-help', 'habits', 'bestseller', 'james-clear'],
      inventory: { quantity: 100, lowStockThreshold: 10, trackQuantity: true, allowBackorder: true },
      images: [
        { url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800', altText: 'Atomic Habits book', sortOrder: 0, isPrimary: true },
      ],
    },
  ];

  for (const productData of products) {
    const { inventory, images, ...product } = productData;
    const created = await prisma.product.create({
      data: {
        ...product,
        inventory: { create: inventory },
        images: { create: images },
      },
    });
  }

  console.log('✅ Products created');

  // ============================================
  // Create Coupons
  // ============================================
  console.log('🎫 Creating coupons...');

  const coupons = [
    {
      code: 'WELCOME10',
      type: CouponType.PERCENTAGE,
      value: 10,
      description: '10% off for new customers',
      minOrderAmount: 50,
      maxDiscountAmount: 50,
      usageLimit: 1000,
      userUsageLimit: 1,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
    {
      code: 'SAVE20',
      type: CouponType.FIXED_AMOUNT,
      value: 20,
      description: '$20 off orders over $100',
      minOrderAmount: 100,
      usageLimit: 500,
      userUsageLimit: 2,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
    {
      code: 'FREESHIP',
      type: CouponType.FREE_SHIPPING,
      value: 0,
      description: 'Free shipping on any order',
      minOrderAmount: 75,
      usageLimit: 200,
      userUsageLimit: 1,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
    {
      code: 'VIP15',
      type: CouponType.PERCENTAGE,
      value: 15,
      description: 'VIP exclusive 15% off',
      minOrderAmount: 200,
      maxDiscountAmount: 100,
      usageLimit: 100,
      userUsageLimit: 5,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isActive: true,
    },
  ];

  for (const coupon of coupons) {
    await prisma.coupon.create({ data: coupon });
  }

  console.log('✅ Coupons created');

  // ============================================
  // Create Addresses for Test Customers
  // ============================================
  console.log('📍 Creating addresses...');

  const testUsers = await prisma.user.findMany({
    where: { role: UserRole.CUSTOMER },
  });

  const addresses = [
    {
      type: AddressType.SHIPPING,
      firstName: 'John',
      lastName: 'Doe',
      street: '123 Main Street',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'USA',
      phone: '+1234567890',
      isDefault: true,
    },
    {
      type: AddressType.BILLING,
      firstName: 'John',
      lastName: 'Doe',
      street: '123 Main Street',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'USA',
      phone: '+1234567890',
      isDefault: true,
    },
  ];

  for (const user of testUsers) {
    for (const addr of addresses) {
      await prisma.address.create({
        data: { ...addr, userId: user.id },
      });
    }
  }

  console.log('✅ Addresses created');

  // ============================================
  // Create Settings
  // ============================================
  console.log('⚙️ Creating settings...');

  const settings = [
    { key: 'site_name', value: 'E-Commerce Platform', description: 'Site name', isPublic: true },
    { key: 'site_description', value: 'Your premier online shopping destination', description: 'Site description', isPublic: true },
    { key: 'default_currency', value: 'USD', description: 'Default currency', isPublic: true },
    { key: 'tax_rate', value: 0.08, description: 'Default tax rate (8%)', isPublic: false },
    { key: 'free_shipping_threshold', value: 100, description: 'Free shipping threshold', isPublic: true },
    { key: 'max_cart_items', value: 50, description: 'Maximum items in cart', isPublic: false },
    { key: 'order_number_prefix', value: 'ORD', description: 'Order number prefix', isPublic: false },
    { key: 'maintenance_mode', value: false, description: 'Maintenance mode toggle', isPublic: false },
  ];

  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: setting,
      create: setting,
    });
  }

  console.log('✅ Settings created');

  // ============================================
  // Create Sample Orders (for demo)
  // ============================================
  console.log('📦 Creating sample orders...');

  const products_list = await prisma.product.findMany({
    take: 5,
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
  const john = await prisma.user.findUnique({ where: { email: 'john@example.com' } });
  const johnAddresses = await prisma.address.findMany({ where: { userId: john!.id } });

  if (john && johnAddresses.length >= 2) {
    const shippingAddr = johnAddresses.find(a => a.type === AddressType.SHIPPING);
    const billingAddr = johnAddresses.find(a => a.type === AddressType.BILLING);

    if (shippingAddr && billingAddr) {
      const orderItems = products_list.slice(0, 3).map((p, i) => ({
        productId: p.id,
        productName: p.name,
        productSku: p.sku,
        productSnapshot: {
          name: p.name,
          sku: p.sku,
          description: p.description,
          images: p.images,
          attributes: {},
        },
        quantity: i + 1,
        unitPrice: Number(p.price),
        totalPrice: Number(p.price) * (i + 1),
        taxAmount: Math.round(Number(p.price) * (i + 1) * 0.08 * 100) / 100,
        discountAmount: 0,
      }));

      const subtotal = orderItems.reduce((sum, item) => sum + item.totalPrice, 0);
      const taxAmount = orderItems.reduce((sum, item) => sum + item.taxAmount, 0);
      const shippingAmount = subtotal >= 100 ? 0 : 9.99;
      const total = subtotal + taxAmount + shippingAmount;

      const order = await prisma.order.create({
        data: {
          orderNumber: `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
          userId: john.id,
          status: OrderStatus.DELIVERED,
          paymentStatus: PaymentStatus.CAPTURED,
          subtotal,
          taxAmount,
          shippingAmount,
          discountAmount: 0,
          total,
          currency: 'USD',
          shippingAddress: {
            firstName: shippingAddr.firstName,
            lastName: shippingAddr.lastName,
            street: shippingAddr.street,
            street2: shippingAddr.street2,
            city: shippingAddr.city,
            state: shippingAddr.state,
            postalCode: shippingAddr.postalCode,
            country: shippingAddr.country,
            phone: shippingAddr.phone,
          },
          billingAddress: {
            firstName: billingAddr.firstName,
            lastName: billingAddr.lastName,
            street: billingAddr.street,
            street2: billingAddr.street2,
            city: billingAddr.city,
            state: billingAddr.state,
            postalCode: billingAddr.postalCode,
            country: billingAddr.country,
            phone: billingAddr.phone,
          },
          items: { create: orderItems },
          deliveredAt: new Date(),
        },
      });

      // Create payment
      await prisma.payment.create({
        data: {
          orderId: order.id,
          provider: PaymentProvider.MOCK,
          providerPaymentId: `mock_${Date.now()}`,
          amount: total,
          currency: 'USD',
          status: PaymentStatus.CAPTURED,
          method: 'credit_card',
          metadata: { last4: '4242', brand: 'Visa' },
          capturedAt: new Date(),
        },
      });

      console.log(`✅ Sample order created: ${order.orderNumber}`);
    }
  }

  // ============================================
  // Create Sample Reviews
  // ============================================
  console.log('⭐ Creating sample reviews...');

  const reviewUsers = await prisma.user.findMany({ where: { role: UserRole.CUSTOMER }, take: 3 });
  const reviewProducts = await prisma.product.findMany({ take: 5 });

  for (const user of reviewUsers) {
    for (const product of reviewProducts.slice(0, 2)) {
      await prisma.review.create({
        data: {
          productId: product.id,
          userId: user.id,
          rating: Math.floor(Math.random() * 2) + 4, // 4-5 stars
          title: 'Great product!',
          comment: 'Really happy with this purchase. High quality and fast shipping.',
          isApproved: true,
          isVerifiedPurchase: true,
          helpfulCount: Math.floor(Math.random() * 10),
          images: [],
        },
      });
    }
  }

  console.log('✅ Sample reviews created');

  // ============================================
  // Create Notifications
  // ============================================
  console.log('🔔 Creating notifications...');

  for (const user of reviewUsers) {
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: NotificationType.ORDER_CONFIRMED,
        title: 'Order Confirmed',
        message: 'Your order has been confirmed and is being processed.',
        data: { orderId: 'sample' },
        isRead: false,
      },
    });
  }

  console.log('✅ Notifications created');

  console.log('🎉 Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
