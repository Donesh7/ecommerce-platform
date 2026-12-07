// Category Routes

import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, requirePermission, optionalAuthMiddleware } from '../middleware/auth';
import { createCategorySchema, updateCategorySchema, categoryFiltersSchema, categoryProductFiltersSchema } from '@ecommerce/validation';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { categoryController } from '../modules/categories/category.controller';
import { uuidSchema } from '@ecommerce/validation';
import { auditAdminAction } from '../middleware/audit';

export const categoryRoutes = Router();

// ============================================
// Public Routes
// ============================================

// List categories (with hierarchy)
categoryRoutes.get('/',
  optionalAuthMiddleware,
  validateQuery(categoryFiltersSchema),
  asyncHandler(categoryController.listCategories)
);

// Get category tree (full hierarchy)
categoryRoutes.get('/tree',
  optionalAuthMiddleware,
  asyncHandler(categoryController.getCategoryTree)
);

// Get category by ID
categoryRoutes.get('/:id',
  optionalAuthMiddleware,
  validateParams(uuidSchema),
  asyncHandler(categoryController.getCategory)
);

// Get category by slug
categoryRoutes.get('/slug/:slug',
  optionalAuthMiddleware,
  asyncHandler(categoryController.getCategoryBySlug)
);

// Get category products
categoryRoutes.get('/:id/products',
  optionalAuthMiddleware,
  validateParams(uuidSchema),
  validateQuery(categoryProductFiltersSchema),
  asyncHandler(categoryController.getCategoryProducts)
);

// ============================================
// Protected Routes (Admin only)
// ============================================

// Create category
categoryRoutes.post('/',
  authMiddleware,
  requirePermission('category:create'),
  auditAdminAction('CATEGORY_CREATED', 'Category'),
  validateBody(createCategorySchema),
  asyncHandler(categoryController.createCategory)
);

// Update category
categoryRoutes.patch('/:id',
  authMiddleware,
  requirePermission('category:update'),
  auditAdminAction('CATEGORY_UPDATED', 'Category'),
  validateParams(uuidSchema),
  validateBody(updateCategorySchema),
  asyncHandler(categoryController.updateCategory)
);

// Delete category (soft delete)
categoryRoutes.delete('/:id',
  authMiddleware,
  requirePermission('category:delete'),
  auditAdminAction('CATEGORY_DELETED', 'Category'),
  validateParams(uuidSchema),
  asyncHandler(categoryController.deleteCategory)
);

// Reorder categories
categoryRoutes.post('/reorder',
  authMiddleware,
  requirePermission('category:update'),
  auditAdminAction('CATEGORIES_REORDERED', 'Category'),
  validateBody(z.object({
    categories: z.array(z.object({
      id: uuidSchema,
      sortOrder: z.number().int().min(0),
      parentId: uuidSchema.nullable().optional(),
    }).strict()).min(1).max(500),
  }).strict()),
  asyncHandler(categoryController.reorderCategories)
);
