// Category Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { categoryService } from './category.service';
import { logger } from '@ecommerce/infrastructure';
import { NotFoundError, UserRole } from '@ecommerce/shared-types';
import { toPublicProductPage } from '../../utils/productResponse';

function canViewInactiveCategories(req: Request): boolean {
  return req.user?.role === UserRole.ADMIN || req.user?.role === UserRole.SUPER_ADMIN;
}

export const categoryController = {
  // List categories
  listCategories: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, parentId, isActive, search } = req.query;

    const result = await categoryService.listCategories({
      page: Number(page),
      limit: Number(limit),
      parentId: parentId as string,
      isActive: canViewInactiveCategories(req)
        ? isActive === 'true' ? true : isActive === 'false' ? false : undefined
        : true,
      search: search as string,
    });

    res.json({ success: true, data: result });
  }),

  // Get category tree (full hierarchy)
  getCategoryTree: asyncHandler(async (_req: Request, res: Response) => {
    const tree = await categoryService.getCategoryTree();
    res.json({ success: true, data: { categories: tree } });
  }),

  // Get category by ID
  getCategory: asyncHandler(async (req: Request, res: Response) => {
    const category = await categoryService.getCategoryById(req.params.id);
    if (!category || (!canViewInactiveCategories(req) && !category.isActive)) {
      throw new NotFoundError('Category', req.params.id);
    }
    res.json({ success: true, data: { category } });
  }),

  // Get category by slug
  getCategoryBySlug: asyncHandler(async (req: Request, res: Response) => {
    const category = await categoryService.getCategoryBySlug(req.params.slug);
    if (!category || (!canViewInactiveCategories(req) && !category.isActive)) {
      throw new NotFoundError('Category', req.params.slug);
    }
    res.json({ success: true, data: { category } });
  }),

  // Get category products
  getCategoryProducts: asyncHandler(async (req: Request, res: Response) => {
    const { page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;

    const result = await categoryService.getCategoryProducts(req.params.id, {
      page: Number(page),
      limit: Number(limit),
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
      includeInactive: false,
    });

    res.json({ success: true, data: toPublicProductPage(result) });
  }),

  // Create category (admin)
  createCategory: asyncHandler(async (req: Request, res: Response) => {
    const category = await categoryService.createCategory(req.body);
    logger.info('Category created', { categoryId: category.id, createdBy: req.user!.id });
    res.status(201).json({ success: true, data: { category } });
  }),

  // Update category (admin)
  updateCategory: asyncHandler(async (req: Request, res: Response) => {
    const category = await categoryService.updateCategory(req.params.id, req.body);
    logger.info('Category updated', { categoryId: req.params.id, updatedBy: req.user!.id });
    res.json({ success: true, data: { category } });
  }),

  // Delete category (admin - soft delete)
  deleteCategory: asyncHandler(async (req: Request, res: Response) => {
    await categoryService.deleteCategory(req.params.id);
    logger.info('Category deleted', { categoryId: req.params.id, deletedBy: req.user!.id });
    res.json({ success: true, message: 'Category deleted successfully' });
  }),

  // Reorder categories (admin)
  reorderCategories: asyncHandler(async (req: Request, res: Response) => {
    const { categories } = req.body; // Array of { id, sortOrder, parentId }
    await categoryService.reorderCategories(categories);
    logger.info('Categories reordered', { updatedBy: req.user!.id });
    res.json({ success: true, message: 'Categories reordered successfully' });
  }),
};
