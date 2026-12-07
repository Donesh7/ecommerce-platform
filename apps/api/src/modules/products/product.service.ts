// Product Service

import { PrismaClient, Product, ProductStatus, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { eventEmitter, EVENTS } from '@ecommerce/infrastructure';
import { NotFoundError, ValidationError, ConflictError } from '@ecommerce/shared-types';
import { PaginatedResponse } from '@ecommerce/shared-types';

const mysqlFullTextStopWords = new Set([
  'a', 'about', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'com', 'de', 'en', 'for', 'from',
  'how', 'i', 'in', 'is', 'it', 'la', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
  'what', 'when', 'where', 'who', 'will', 'with', 'und', 'www',
]);

function toMySqlFullTextQuery(value: string): string | undefined {
  const terms = value.normalize('NFKC').match(/[\p{L}\p{N}]+/gu) || [];
  const searchableTerms = [...new Set(terms.map(term => term.toLowerCase()))]
    .filter(term => term.length >= 3 && !mysqlFullTextStopWords.has(term));
  if (!searchableTerms.length) return undefined;
  return searchableTerms.map(term => `+${term}*`).join(' ');
}

function buildProductSearchFilter(value: string, includeCategory: boolean): Prisma.ProductWhereInput {
  return {
    OR: [
      { name: { contains: value } },
      { shortDescription: { contains: value } },
      { description: { contains: value } },
      { sku: { contains: value } },
      ...(includeCategory ? [
        { category: { name: { contains: value } } },
        { category: { slug: { contains: value } } },
      ] : []),
    ],
  };
}

export const productService = {
  // List products with filters, sorting, pagination
  async listProducts(params: {
    page: number;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    categoryId?: string;
    status?: ProductStatus;
    isFeatured?: boolean;
    minPrice?: number;
    maxPrice?: number;
    search?: string;
    tags?: string[];
    inStock?: boolean;
  }): Promise<PaginatedResponse<Product>> {
    const { page, limit, sortBy = 'createdAt', sortOrder = 'desc', ...filters } = params;

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(filters.categoryId && { categoryId: filters.categoryId }),
      ...(filters.status && { status: filters.status }),
      ...(filters.isFeatured !== undefined && { isFeatured: filters.isFeatured }),
      ...((filters.minPrice !== undefined || filters.maxPrice !== undefined) && { price: {
        ...(filters.minPrice !== undefined && { gte: filters.minPrice }),
        ...(filters.maxPrice !== undefined && { lte: filters.maxPrice }),
      } }),
      ...(filters.search && buildProductSearchFilter(filters.search, true)),
      ...(filters.tags?.length && {
        AND: [{ OR: filters.tags.map((tag) => ({ tags: { array_contains: tag } })) }],
      }),
      ...(filters.inStock && {
        inventory: { quantity: { gt: 0 } },
      }),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput = sortBy === 'reviews'
      ? { reviews: { _count: sortOrder } }
      : { [sortBy]: sortOrder };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          inventory: { select: { quantity: true, reservedQuantity: true, lowStockThreshold: true, trackQuantity: true, allowBackorder: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return {
      data: products,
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

  // Get product by ID with full details
  async getProductById(productId: string) {
    return prisma.product.findUnique({
      where: { id: productId, deletedAt: null },
      include: {
        category: { select: { id: true, name: true, slug: true, parentId: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        inventory: true,
        reviews: {
          where: { isApproved: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        _count: { select: { reviews: true, wishlist: true, orderItems: true } },
      },
    });
  },

  // Get product by slug
  async getProductBySlug(slug: string) {
    return prisma.product.findUnique({
      where: { slug, deletedAt: null },
      include: {
        category: { select: { id: true, name: true, slug: true, parentId: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        inventory: true,
        reviews: {
          where: { isApproved: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        _count: { select: { reviews: true, wishlist: true, orderItems: true } },
      },
    });
  },

  // Get featured products
  async getFeaturedProducts(limit: number = 10) {
    return prisma.product.findMany({
      where: { isFeatured: true, status: ProductStatus.ACTIVE, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        inventory: { select: { quantity: true, reservedQuantity: true, trackQuantity: true, allowBackorder: true } },
      },
    });
  },

  // Get related products (same category)
  async getRelatedProducts(productId: string, limit: number = 4) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { categoryId: true },
    });

    if (!product) return [];

    return prisma.product.findMany({
      where: {
        categoryId: product.categoryId,
        id: { not: productId },
        status: ProductStatus.ACTIVE,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        inventory: { select: { quantity: true, reservedQuantity: true, trackQuantity: true, allowBackorder: true } },
      },
    });
  },

  // Search products with advanced options
  async searchProducts(params: {
    page: number;
    limit: number;
    query?: string;
    categoryId?: string;
    minPrice?: number;
    maxPrice?: number;
    inStock?: boolean;
    tags?: string[];
    sortBy?: 'relevance' | 'price' | 'newest' | 'rating' | 'popularity';
    sortOrder?: 'asc' | 'desc';
  }): Promise<PaginatedResponse<Product>> {
    const { page, limit, query, ...filters } = params;
    const fullTextQuery = query ? toMySqlFullTextQuery(query) : undefined;

    if (fullTextQuery && query) {
      const conditions: Prisma.Sql[] = [
        Prisma.sql`p.deletedAt IS NULL`,
        Prisma.sql`p.status = ${ProductStatus.ACTIVE}`,
        Prisma.sql`MATCH(p.name, p.shortDescription, p.description, p.sku) AGAINST (${fullTextQuery} IN BOOLEAN MODE)`,
      ];
      if (filters.categoryId) conditions.push(Prisma.sql`p.categoryId = ${filters.categoryId}`);
      if (filters.minPrice !== undefined) conditions.push(Prisma.sql`p.price >= ${filters.minPrice}`);
      if (filters.maxPrice !== undefined) conditions.push(Prisma.sql`p.price <= ${filters.maxPrice}`);
      if (filters.inStock) {
        conditions.push(Prisma.sql`EXISTS (SELECT 1 FROM inventories i WHERE i.productId = p.id AND i.quantity > 0)`);
      }
      if (filters.tags?.length) {
        conditions.push(Prisma.sql`(${Prisma.join(
          filters.tags.map(tag => Prisma.sql`JSON_CONTAINS(p.tags, JSON_QUOTE(${tag}))`),
          ' OR ',
        )})`);
      }

      const whereSql = Prisma.join(conditions, ' AND ');
      const sortBy = filters.sortBy || 'relevance';
      const sortOrder = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';
      let orderSql: Prisma.Sql;
      switch (sortBy) {
        case 'price':
          orderSql = Prisma.sql`p.price ${Prisma.raw(filters.sortOrder === 'desc' ? 'DESC' : 'ASC')}, p.createdAt DESC`;
          break;
        case 'newest':
          orderSql = Prisma.sql`p.createdAt DESC`;
          break;
        case 'rating':
          orderSql = Prisma.sql`(SELECT COUNT(*) FROM reviews r WHERE r.productId = p.id) DESC, p.createdAt DESC`;
          break;
        case 'popularity':
          orderSql = Prisma.sql`(SELECT COUNT(*) FROM order_items oi WHERE oi.productId = p.id) DESC, p.createdAt DESC`;
          break;
        default:
          orderSql = Prisma.sql`MATCH(p.name, p.shortDescription, p.description, p.sku) AGAINST (${fullTextQuery} IN BOOLEAN MODE) ${Prisma.raw(sortOrder)}, p.createdAt DESC`;
      }

      const [rows, countRows] = await Promise.all([
        prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT p.id FROM products p WHERE ${whereSql}
          ORDER BY ${orderSql} LIMIT ${limit} OFFSET ${(page - 1) * limit}
        `),
        prisma.$queryRaw<{ total: bigint }[]>(Prisma.sql`
          SELECT COUNT(*) AS total FROM products p WHERE ${whereSql}
        `),
      ]);
      const products = rows.length ? await prisma.product.findMany({
        where: { id: { in: rows.map(row => row.id) } },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { where: { isPrimary: true }, take: 1 },
          inventory: { select: { quantity: true, reservedQuantity: true, trackQuantity: true, allowBackorder: true } },
        },
      }) : [];
      const byId = new Map(products.map(product => [product.id, product]));
      const orderedProducts = rows.map(row => byId.get(row.id)).filter((product): product is NonNullable<typeof product> => Boolean(product));
      const total = Number(countRows[0]?.total || 0);
      const totalPages = Math.ceil(total / limit);
      return {
        data: orderedProducts,
        meta: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
      };
    }

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      status: ProductStatus.ACTIVE,
      ...(filters.categoryId && { categoryId: filters.categoryId }),
      ...((filters.minPrice !== undefined || filters.maxPrice !== undefined) && {
        price: {
          ...(filters.minPrice !== undefined && { gte: filters.minPrice }),
          ...(filters.maxPrice !== undefined && { lte: filters.maxPrice }),
        },
      }),
      ...(filters.inStock && { inventory: { quantity: { gt: 0 } } }),
      ...(query && buildProductSearchFilter(query, false)),
      ...(filters.tags?.length && {
        AND: [{ OR: filters.tags.map(tag => ({ tags: { array_contains: tag } })) }],
      }),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput = filters.sortBy === 'price'
      ? { price: filters.sortOrder || 'asc' }
      : filters.sortBy === 'rating'
        ? { reviews: { _count: 'desc' } }
        : filters.sortBy === 'popularity'
          ? { orderItems: { _count: 'desc' } }
          : { createdAt: 'desc' };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { where: { isPrimary: true }, take: 1 },
          inventory: { select: { quantity: true, reservedQuantity: true, trackQuantity: true, allowBackorder: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);

    return {
      data: products,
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

  // Create product (admin)
  async createProduct(data: {
    sku: string;
    name: string;
    slug: string;
    description?: string;
    shortDescription?: string;
    price: number;
    compareAtPrice?: number;
    cost?: number;
    weight?: number;
    categoryId: string;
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
  }, createdBy: string): Promise<Product> {
    // Check if SKU exists
    const existingSku = await prisma.product.findUnique({ where: { sku: data.sku } });
    if (existingSku) {
      throw new ValidationError('SKU already exists', { field: 'sku' });
    }

    // Check if slug exists
    const existingSlug = await prisma.product.findUnique({ where: { slug: data.slug } });
    if (existingSlug) {
      throw new ValidationError('Slug already exists', { field: 'slug' });
    }

    // Verify category exists
    const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!category) {
      throw new NotFoundError('Category', data.categoryId);
    }

    // Create product with inventory and images in transaction
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          sku: data.sku,
          name: data.name,
          slug: data.slug,
          description: data.description,
          shortDescription: data.shortDescription,
          price: data.price,
          compareAtPrice: data.compareAtPrice,
          cost: data.cost,
          weight: data.weight,
          categoryId: data.categoryId,
          status: data.status || ProductStatus.ACTIVE,
          isFeatured: data.isFeatured || false,
          tags: data.tags || [],
          metaTitle: data.metaTitle,
          metaDescription: data.metaDescription,
          inventory: data.inventory ? {
            create: {
              quantity: data.inventory.quantity,
              lowStockThreshold: data.inventory.lowStockThreshold || 10,
              trackQuantity: data.inventory.trackQuantity ?? true,
              allowBackorder: data.inventory.allowBackorder ?? false,
            },
          } : {
            create: { quantity: 0 },
          },
          images: data.images ? {
            create: data.images.map((img, idx) => ({
              url: img.url,
              altText: img.altText,
              sortOrder: img.sortOrder ?? idx,
              isPrimary: img.isPrimary ?? idx === 0,
            })),
          } : undefined,
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: true,
          inventory: true,
        },
      });

      // Emit event
      eventEmitter.emit(EVENTS.PRODUCT_CREATED, { productId: created.id, createdBy }).catch(() => {});

      return created;
    });

    logger.info('Product created', { productId: product.id, sku: product.sku, createdBy });
    return product;
  },

  // Update product (admin)
  async updateProduct(productId: string, data: {
    name?: string;
    slug?: string;
    description?: string;
    shortDescription?: string;
    price?: number;
    compareAtPrice?: number | null;
    cost?: number | null;
    weight?: number | null;
    categoryId?: string;
    status?: ProductStatus;
    isFeatured?: boolean;
    tags?: string[];
    metaTitle?: string;
    metaDescription?: string;
    images?: Array<{ url: string; altText?: string; sortOrder?: number; isPrimary?: boolean }>;
  }): Promise<Product> {
    // Check if product exists
    const existing = await prisma.product.findUnique({ where: { id: productId, deletedAt: null } });
    if (!existing) {
      throw new NotFoundError('Product', productId);
    }

    // Check slug uniqueness if changing
    if (data.slug && data.slug !== existing.slug) {
      const slugExists = await prisma.product.findUnique({ where: { slug: data.slug } });
      if (slugExists) {
        throw new ValidationError('Slug already exists', { field: 'slug' });
      }
    }

    // Verify category if changing
    if (data.categoryId) {
      const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
      if (!category) {
        throw new NotFoundError('Category', data.categoryId);
      }
    }

    const { images, ...productFields } = data;
    const product = await prisma.product.update({
      where: { id: productId },
      data: {
        ...productFields,
        ...(images !== undefined ? {
          images: {
            deleteMany: {},
            create: images.map((image, index) => ({
              url: image.url,
              altText: image.altText,
              sortOrder: image.sortOrder ?? index,
              isPrimary: image.isPrimary ?? index === 0,
            })),
          },
        } : {}),
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: true,
        inventory: true,
      },
    });

    // Emit event
    eventEmitter.emit(EVENTS.PRODUCT_UPDATED, { productId, updatedBy: 'admin' }).catch(() => {});

    logger.info('Product updated', { productId });
    return product;
  },

  // Soft delete product (admin)
  async deleteProduct(productId: string): Promise<void> {
    const product = await prisma.product.findUnique({ where: { id: productId, deletedAt: null } });
    if (!product) {
      throw new NotFoundError('Product', productId);
    }

    await prisma.product.update({
      where: { id: productId },
      data: {
        deletedAt: new Date(),
        status: ProductStatus.DISCONTINUED,
        slug: `deleted_${Date.now()}_${product.slug}`,
      },
    });

    // Emit event
    eventEmitter.emit(EVENTS.PRODUCT_DELETED, { productId }).catch(() => {});

    logger.info('Product deleted', { productId });
  },

  // Update inventory (admin)
  async updateInventory(productId: string, data: {
    quantity?: number;
    lowStockThreshold?: number;
    trackQuantity?: boolean;
    allowBackorder?: boolean;
  }) {
    const inventory = await prisma.$transaction(async (tx) => {
      const current = await tx.inventory.findUnique({ where: { productId } });
      if (!current) {
        return tx.inventory.create({
          data: {
            productId,
            quantity: data.quantity ?? 0,
            lowStockThreshold: data.lowStockThreshold ?? 10,
            trackQuantity: data.trackQuantity ?? true,
            allowBackorder: data.allowBackorder ?? false,
          },
        });
      }

      const trackQuantity = data.trackQuantity ?? current.trackQuantity;
      const allowBackorder = data.allowBackorder ?? current.allowBackorder;
      const quantity = data.quantity ?? current.quantity;
      const reservationConstraint = !trackQuantity
        ? { reservedQuantity: 0 }
        : !allowBackorder
          ? { reservedQuantity: { lte: quantity } }
          : {};
      const updated = await tx.inventory.updateMany({
        where: { productId, ...reservationConstraint },
        data,
      });
      if (updated.count !== 1) {
        throw new ConflictError('Inventory cannot be changed while it conflicts with pending order reservations');
      }
      return tx.inventory.findUniqueOrThrow({ where: { productId } });
    });

    // Check for low stock
    if (data.quantity !== undefined && data.quantity <= (inventory.lowStockThreshold || 10)) {
      eventEmitter.emit(EVENTS.INVENTORY_LOW_STOCK, {
        productId,
        quantity: inventory.quantity,
        threshold: inventory.lowStockThreshold,
      }).catch(() => {});
    }

    return inventory;
  },

  // Bulk update products (admin)
  async bulkUpdateProducts(ids: string[], updates: Partial<{
    status: ProductStatus;
    isFeatured: boolean;
    categoryId: string;
  }>): Promise<number> {
    const result = await prisma.product.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: updates,
    });

    logger.info('Bulk product update', { count: result.count, updates });
    return result.count;
  },

  // Get low stock products (admin)
  async getLowStockProducts() {
    return prisma.product.findMany({
      where: {
        deletedAt: null,
        inventory: {
          trackQuantity: true,
          quantity: { lte: prisma.inventory.fields.lowStockThreshold },
        },
      },
      include: {
        inventory: true,
        category: { select: { name: true } },
        images: { where: { isPrimary: true }, take: 1 },
      },
      orderBy: { inventory: { quantity: 'asc' } },
    });
  },

  // Reserve inventory (for order placement)
  async reserveInventory(productId: string, quantity: number, db: PrismaClient | Prisma.TransactionClient = prisma): Promise<boolean> {
    const inventory = await db.inventory.findUnique({ where: { productId } });
    if (!inventory) return false;
    if (!inventory.trackQuantity) return true;

    // Keep the availability check and reservation in one database statement.
    // The predicate is re-evaluated after concurrent row locks are released.
    const updated = await db.$executeRaw(Prisma.sql`
      UPDATE inventories
      SET reservedQuantity = reservedQuantity + ${quantity}
      WHERE productId = ${productId}
        AND trackQuantity = TRUE
        AND (allowBackorder = TRUE OR quantity >= reservedQuantity + ${quantity})
    `);
    return updated === 1;
  },

  // Release inventory (for order cancellation)
  async releaseInventory(productId: string, quantity: number, db: PrismaClient | Prisma.TransactionClient = prisma): Promise<void> {
    const inventory = await db.inventory.findUnique({ where: { productId } });
    if (!inventory?.trackQuantity) return;
    const updated = await db.inventory.updateMany({
      where: { productId, reservedQuantity: { gte: quantity } },
      data: { reservedQuantity: { decrement: quantity } },
    });
    if (updated.count !== 1) throw new ConflictError('Inventory reservation is no longer available');
  },

  // Confirm inventory reservation (for order completion)
  async confirmInventoryReservation(productId: string, quantity: number, db: PrismaClient | Prisma.TransactionClient = prisma): Promise<{ productId: string; quantity: number; threshold: number } | null> {
    const current = await db.inventory.findUnique({ where: { productId } });
    if (!current?.trackQuantity) return null;
    const updated = await db.inventory.updateMany({
      where: {
        productId,
        reservedQuantity: { gte: quantity },
        OR: [
          { allowBackorder: true },
          { quantity: { gte: quantity } },
        ],
      },
      data: {
        quantity: { decrement: quantity },
        reservedQuantity: { decrement: quantity },
      },
    });
    if (updated.count !== 1) throw new ConflictError('Inventory reservation cannot be committed');

    // Return the low-stock event so transactional callers can emit it after commit.
    const inventory = await db.inventory.findUnique({ where: { productId } });
    if (inventory && inventory.trackQuantity && inventory.quantity <= inventory.lowStockThreshold) {
      return {
        productId,
        quantity: inventory.quantity,
        threshold: inventory.lowStockThreshold,
      };
    }
    return null;
  },
};
