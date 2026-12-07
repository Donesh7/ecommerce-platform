// Category Service

import { Category, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { NotFoundError, ValidationError } from '@ecommerce/shared-types';
import { PaginatedResponse } from '@ecommerce/shared-types';

export const categoryService = {
  // List categories with filters
  async listCategories(params: {
    page: number;
    limit: number;
    parentId?: string;
    isActive?: boolean;
    search?: string;
  }): Promise<PaginatedResponse<Category>> {
    const { page, limit, parentId, isActive, search } = params;

    const where: Prisma.CategoryWhereInput = {
      deletedAt: null,
      ...(parentId !== undefined && { parentId: parentId || null }),
      ...(isActive !== undefined && { isActive }),
      ...(search && {
        OR: [
          { name: { contains: search } },
          { description: { contains: search } },
        ],
      }),
    };


    const [categories, total] = await Promise.all([
      prisma.category.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          _count: { select: { products: true, children: true } },
          parent: { select: { id: true, name: true, slug: true } },
        },
      }),
      prisma.category.count({ where }),
    ]);

    return {
      data: categories,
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

  // Get full category tree (hierarchy)
  async getCategoryTree(): Promise<Category[]> {
    const categories = await prisma.category.findMany({
      where: { deletedAt: null, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        children: {
          where: { isActive: true, deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: {
            children: {
              where: { isActive: true, deletedAt: null },
              orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            },
          },
        },
      },
    });

    // Build tree - only return root categories
    return categories.filter(c => !c.parentId);
  },

  // Get category by ID
  async getCategoryById(categoryId: string) {
    return prisma.category.findUnique({
      where: { id: categoryId, deletedAt: null },
      include: {
        parent: { select: { id: true, name: true, slug: true } },
        children: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        _count: { select: { products: true } },
      },
    });
  },

  // Get category by slug
  async getCategoryBySlug(slug: string) {
    return prisma.category.findUnique({
      where: { slug, deletedAt: null },
      include: {
        parent: { select: { id: true, name: true, slug: true } },
        children: {
          where: { deletedAt: null },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        _count: { select: { products: true } },
      },
    });
  },

  // Get category products
  async getCategoryProducts(categoryId: string, params: {
    page: number;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    includeInactive?: boolean;
  }) {
    const { page, limit, sortBy = 'createdAt', sortOrder = 'desc', includeInactive = false } = params;

    const category = await prisma.category.findUnique({ where: { id: categoryId, deletedAt: null } });
    if (!category || (!includeInactive && !category.isActive)) {
      throw new NotFoundError('Category', categoryId);
    }

    // Get all descendant category IDs
    const descendantIds = await this.getDescendantIds(categoryId);
    const allCategoryIds = [categoryId, ...descendantIds];

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      status: 'ACTIVE',
      categoryId: { in: allCategoryIds },
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        include: {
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

  // Get all descendant category IDs recursively
  async getDescendantIds(categoryId: string): Promise<string[]> {
    const children = await prisma.category.findMany({
      where: { parentId: categoryId, deletedAt: null },
      select: { id: true },
    });

    let ids = children.map(c => c.id);
    for (const child of children) {
      ids = ids.concat(await this.getDescendantIds(child.id));
    }
    return ids;
  },

  // Create category
  async createCategory(data: {
    name: string;
    slug: string;
    description?: string;
    parentId?: string;
    image?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }): Promise<Category> {
    // Check slug uniqueness
    const existing = await prisma.category.findUnique({ where: { slug: data.slug } });
    if (existing) {
      throw new ValidationError('Slug already exists', { field: 'slug' });
    }

    // Verify parent exists if provided
    if (data.parentId) {
      const parent = await prisma.category.findUnique({ where: { id: data.parentId, deletedAt: null } });
      if (!parent) {
        throw new NotFoundError('Parent category', data.parentId);
      }
    }

    const category = await prisma.category.create({
      data: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        parentId: data.parentId,
        image: data.image,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
      },
    });

    logger.info('Category created', { categoryId: category.id });
    return category;
  },

  // Update category
  async updateCategory(categoryId: string, data: {
    name?: string;
    slug?: string;
    description?: string;
    parentId?: string | null;
    image?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }): Promise<Category> {
    const existing = await prisma.category.findUnique({ where: { id: categoryId, deletedAt: null } });
    if (!existing) {
      throw new NotFoundError('Category', categoryId);
    }

    // Check slug uniqueness if changing
    if (data.slug && data.slug !== existing.slug) {
      const slugExists = await prisma.category.findUnique({ where: { slug: data.slug } });
      if (slugExists) {
        throw new ValidationError('Slug already exists', { field: 'slug' });
      }
    }

    // Verify parent exists if changing
    if (data.parentId) {
      // Prevent circular reference
      if (data.parentId === categoryId) {
        throw new ValidationError('Category cannot be its own parent');
      }

      const descendants = await this.getDescendantIds(categoryId);
      if (descendants.includes(data.parentId)) {
        throw new ValidationError('Cannot move category to its own descendant');
      }

      const parent = await prisma.category.findUnique({ where: { id: data.parentId, deletedAt: null } });
      if (!parent) {
        throw new NotFoundError('Parent category', data.parentId);
      }
    }

    const category = await prisma.category.update({
      where: { id: categoryId },
      data,
    });

    logger.info('Category updated', { categoryId });
    return category;
  },

  // Soft delete category
  async deleteCategory(categoryId: string): Promise<void> {
    const category = await prisma.category.findUnique({ where: { id: categoryId, deletedAt: null } });
    if (!category) {
      throw new NotFoundError('Category', categoryId);
    }

    // Check for children
    const childrenCount = await prisma.category.count({ where: { parentId: categoryId, deletedAt: null } });
    if (childrenCount > 0) {
      throw new ValidationError('Cannot delete category with subcategories. Move or delete subcategories first.');
    }

    // Check for products
    const productsCount = await prisma.product.count({ where: { categoryId, deletedAt: null } });
    if (productsCount > 0) {
      throw new ValidationError('Cannot delete category with products. Move or delete products first.');
    }

    await prisma.category.update({
      where: { id: categoryId },
      data: {
        deletedAt: new Date(),
        slug: `deleted_${Date.now()}_${category.slug}`,
      },
    });

    logger.info('Category deleted', { categoryId });
  },

  // Reorder categories
  async reorderCategories(categories: Array<{ id: string; sortOrder: number; parentId?: string | null }>): Promise<void> {
    await prisma.$transaction(async (tx) => {
      for (const cat of categories) {
        await tx.category.update({
          where: { id: cat.id },
          data: {
            sortOrder: cat.sortOrder,
            ...(cat.parentId !== undefined && { parentId: cat.parentId }),
          },
        });
      }
    });
  },
};
