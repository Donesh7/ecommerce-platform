// Product Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { productService } from './product.service';
import { logger } from '@ecommerce/infrastructure';
import { NotFoundError } from '@ecommerce/shared-types';
import { toPublicProduct, toPublicProductPage } from '../../utils/productResponse';

export const productController = {
  // List products with filters
  listProducts: asyncHandler(async (req: Request, res: Response) => {
    const {
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      categoryId,
      isFeatured,
      minPrice,
      maxPrice,
      search,
      tags,
      inStock,
    } = req.query;

    const result = await productService.listProducts({
      page: Number(page),
      limit: Number(limit),
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
      categoryId: categoryId as string,
      // Public catalog requests never expose drafts or unpublished products,
      // even for an authenticated admin. Admins use the permission-checked list below.
      status: 'ACTIVE',
      isFeatured: isFeatured === 'true' ? true : isFeatured === 'false' ? false : undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      search: search as string,
      tags: Array.isArray(tags)
        ? tags.map((tag) => String(tag))
        : typeof tags === 'string'
          ? tags.split(',').map((tag) => tag.trim()).filter(Boolean)
          : undefined,
      inStock: inStock === 'true' ? true : inStock === 'false' ? false : undefined,
    });

    res.json({ success: true, data: toPublicProductPage(result) });
  }),

  // Admin product list includes internal fields such as cost and requires RBAC.
  listAdminProducts: asyncHandler(async (req: Request, res: Response) => {
    const {
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      categoryId,
      status,
      isFeatured,
      minPrice,
      maxPrice,
      search,
      tags,
      inStock,
    } = req.query;

    const result = await productService.listProducts({
      page: Number(page),
      limit: Number(limit),
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
      categoryId: categoryId as string,
      status: status as any,
      isFeatured: isFeatured === 'true' ? true : isFeatured === 'false' ? false : undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      search: search as string,
      tags: Array.isArray(tags)
        ? tags.map((tag) => String(tag))
        : typeof tags === 'string'
          ? tags.split(',').map((tag) => tag.trim()).filter(Boolean)
          : undefined,
      inStock: inStock === 'true' ? true : inStock === 'false' ? false : undefined,
    });

    res.json({ success: true, data: result });
  }),

  // Get product by ID
  getProduct: asyncHandler(async (req: Request, res: Response) => {
    const product = await productService.getProductById(req.params.id);
    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundError('Product', req.params.id);
    }
    res.json({ success: true, data: { product: toPublicProduct(product) } });
  }),

  getAdminProduct: asyncHandler(async (req: Request, res: Response) => {
    const product = await productService.getProductById(req.params.id);
    if (!product) throw new NotFoundError('Product', req.params.id);
    res.json({ success: true, data: { product } });
  }),

  // Get product by slug
  getProductBySlug: asyncHandler(async (req: Request, res: Response) => {
    const product = await productService.getProductBySlug(req.params.slug);
    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundError('Product', req.params.slug);
    }
    res.json({ success: true, data: { product: toPublicProduct(product) } });
  }),

  // Get featured products
  getFeaturedProducts: asyncHandler(async (req: Request, res: Response) => {
    const { limit = 10 } = req.query;
    const products = await productService.getFeaturedProducts(Number(limit));
    res.json({ success: true, data: { products: products.map(toPublicProduct) } });
  }),

  // Get related products
  getRelatedProducts: asyncHandler(async (req: Request, res: Response) => {
    const { limit = 4 } = req.query;
    const products = await productService.getRelatedProducts(req.params.id, Number(limit));
    res.json({ success: true, data: { products: products.map(toPublicProduct) } });
  }),

  // Search products
  searchProducts: asyncHandler(async (req: Request, res: Response) => {
    const {
      page = 1,
      limit = 20,
      q,
      categoryId,
      minPrice,
      maxPrice,
      inStock,
      tags,
      sortBy = 'relevance',
      sortOrder = 'desc',
    } = req.query;

    const result = await productService.searchProducts({
      page: Number(page),
      limit: Number(limit),
      query: q as string,
      categoryId: categoryId as string,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      inStock: inStock === 'true' ? true : inStock === 'false' ? false : undefined,
      tags: Array.isArray(tags)
        ? tags.map(tag => String(tag))
        : typeof tags === 'string'
          ? tags.split(',').map(tag => tag.trim()).filter(Boolean)
          : undefined,
      sortBy: sortBy as any,
      sortOrder: sortOrder as 'asc' | 'desc',
    });

    res.json({ success: true, data: toPublicProductPage(result) });
  }),

  // Create product (admin)
  createProduct: asyncHandler(async (req: Request, res: Response) => {
    const product = await productService.createProduct(req.body, req.user!.id);
    logger.info('Product created', { productId: product.id, createdBy: req.user!.id });
    res.status(201).json({ success: true, data: { product } });
  }),

  // Update product (admin)
  updateProduct: asyncHandler(async (req: Request, res: Response) => {
    const product = await productService.updateProduct(req.params.id, req.body);
    logger.info('Product updated', { productId: req.params.id, updatedBy: req.user!.id });
    res.json({ success: true, data: { product } });
  }),

  // Delete product (admin - soft delete)
  deleteProduct: asyncHandler(async (req: Request, res: Response) => {
    await productService.deleteProduct(req.params.id);
    logger.info('Product deleted', { productId: req.params.id, deletedBy: req.user!.id });
    res.json({ success: true, message: 'Product deleted successfully' });
  }),

  // Update product inventory (admin)
  updateInventory: asyncHandler(async (req: Request, res: Response) => {
    const { quantity, lowStockThreshold, trackQuantity, allowBackorder } = req.body;
    const inventory = await productService.updateInventory(req.params.id, {
      quantity,
      lowStockThreshold,
      trackQuantity,
      allowBackorder,
    });
    logger.info('Inventory updated', { productId: req.params.id, updatedBy: req.user!.id });
    res.json({ success: true, data: { inventory } });
  }),

  // Bulk update products (admin)
  bulkUpdateProducts: asyncHandler(async (req: Request, res: Response) => {
    const { ids, updates } = req.body;
    const count = await productService.bulkUpdateProducts(ids, updates);
    logger.info('Bulk product update', { count, updatedBy: req.user!.id });
    res.json({ success: true, data: { updated: count } });
  }),

  // Get low stock products (admin)
  getLowStockProducts: asyncHandler(async (req: Request, res: Response) => {
    const products = await productService.getLowStockProducts();
    res.json({ success: true, data: { products } });
  }),
};
