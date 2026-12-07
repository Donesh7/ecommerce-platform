// Product Routes

import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware, requirePermission, optionalAuthMiddleware } from '../middleware/auth';
import { createProductSchema, updateProductSchema, productFiltersSchema, searchProductsSchema, updateInventorySchema, uuidSchema, featuredProductsQuerySchema, relatedProductsQuerySchema } from '@ecommerce/validation';
import { validateBody, validateQuery, validateParams } from '../middleware/validate';
import { productController } from '../modules/products/product.controller';
import { auditAdminAction } from '../middleware/audit';

export const productRoutes = Router();

// ============================================
// Public Routes
// ============================================

// List products with filters, sorting, pagination
productRoutes.get('/',
  optionalAuthMiddleware,
  validateQuery(productFiltersSchema),
  asyncHandler(productController.listProducts)
);

// Admin product data includes internal cost values and stays behind RBAC.
productRoutes.get('/admin/list',
  authMiddleware,
  requirePermission('product:read'),
  validateQuery(productFiltersSchema),
  asyncHandler(productController.listAdminProducts)
);

// Static admin paths must come before the parameterized admin detail route.
productRoutes.get('/admin/low-stock',
  authMiddleware,
  requirePermission('product:read'),
  asyncHandler(productController.getLowStockProducts)
);
productRoutes.get('/admin/:id',
  authMiddleware,
  requirePermission('product:read'),
  validateParams(uuidSchema),
  asyncHandler(productController.getAdminProduct)
);

// Get product by ID
productRoutes.get('/:id',
  optionalAuthMiddleware,
  validateParams(uuidSchema),
  asyncHandler(productController.getProduct)
);

// Get product by slug
productRoutes.get('/slug/:slug',
  optionalAuthMiddleware,
  asyncHandler(productController.getProductBySlug)
);

// Get featured products
productRoutes.get('/featured/list',
  optionalAuthMiddleware,
  validateQuery(featuredProductsQuerySchema),
  asyncHandler(productController.getFeaturedProducts)
);

// Get related products
productRoutes.get('/:id/related',
  optionalAuthMiddleware,
  validateParams(uuidSchema),
  validateQuery(relatedProductsQuerySchema),
  asyncHandler(productController.getRelatedProducts)
);

// Search products
productRoutes.get('/search/q',
  optionalAuthMiddleware,
  validateQuery(searchProductsSchema),
  asyncHandler(productController.searchProducts)
);

// ============================================
// Protected Routes (Admin only)
// ============================================

// Create product
productRoutes.post('/',
  authMiddleware,
  requirePermission('product:create'),
  auditAdminAction('PRODUCT_CREATED', 'Product'),
  validateBody(createProductSchema),
  asyncHandler(productController.createProduct)
);

// Update product
productRoutes.patch('/:id',
  authMiddleware,
  requirePermission('product:update'),
  auditAdminAction('PRODUCT_UPDATED', 'Product'),
  validateParams(uuidSchema),
  validateBody(updateProductSchema),
  asyncHandler(productController.updateProduct)
);

// Delete product (soft delete)
productRoutes.delete('/:id',
  authMiddleware,
  requirePermission('product:delete'),
  auditAdminAction('PRODUCT_DELETED', 'Product'),
  validateParams(uuidSchema),
  asyncHandler(productController.deleteProduct)
);

// Update product inventory
productRoutes.patch('/:id/inventory',
  authMiddleware,
  requirePermission('product:update'),
  auditAdminAction('PRODUCT_INVENTORY_UPDATED', 'Product'),
  validateParams(uuidSchema),
  validateBody(updateInventorySchema),
  asyncHandler(productController.updateInventory)
);

// Bulk update products
productRoutes.post('/bulk-update',
  authMiddleware,
  requirePermission('product:update'),
  auditAdminAction('PRODUCTS_BULK_UPDATED', 'Product'),
  validateBody(z.object({
    ids: z.array(uuidSchema).min(1).max(100),
    updates: z.object({
      status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'OUT_OF_STOCK', 'DISCONTINUED']).optional(),
      isFeatured: z.boolean().optional(),
      categoryId: uuidSchema.optional(),
    }).strict().refine((updates) => Object.keys(updates).length > 0, 'At least one update is required'),
  }).strict()),
  asyncHandler(productController.bulkUpdateProducts)
);

