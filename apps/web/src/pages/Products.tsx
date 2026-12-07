// Products Listing Page

import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, Filter, X, Grid, List, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiClient } from '../services/api';
import { Product } from '@ecommerce/shared-types';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Modal } from '../components/ui/Modal';

const SORT_OPTIONS = [
  { value: 'createdAt-desc', label: 'Newest' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'name-asc', label: 'Name: A-Z' },
  { value: 'name-desc', label: 'Name: Z-A' },
  { value: 'rating-desc', label: 'Most Reviewed' },
];

const PRICE_RANGES = [
  { label: 'Under $25', min: 0, max: 25 },
  { label: '$25 - $50', min: 25, max: 50 },
  { label: '$50 - $100', min: 50, max: 100 },
  { label: '$100 - $250', min: 100, max: 250 },
  { label: '$250 - $500', min: 250, max: 500 },
  { label: 'Over $500', min: 500, max: null },
];

export function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const selectedCategory = searchParams.get('category') || '';
  const searchQuery = searchParams.get('q') || '';
  const sortBy = searchParams.get('sort') || 'createdAt-desc';
  const inStockOnly = searchParams.get('inStock') === 'true';
  const minPriceParam = searchParams.get('minPrice');
  const maxPriceParam = searchParams.get('maxPrice');
  const priceRange = React.useMemo(() => ({
    min: minPriceParam === null ? undefined : Number(minPriceParam),
    max: maxPriceParam === null ? undefined : Number(maxPriceParam),
  }), [minPriceParam, maxPriceParam]);

  // Keep pagination state in sync with URL navigation. All filters derive directly from
  // searchParams so browser Back/Forward restores the exact product listing.
  useEffect(() => {
    const requestedPage = Number(searchParams.get('page'));
    setPagination(current => ({ ...current, page: Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1 }));
  }, [searchParams]);

  const updateQuery = (key: string, value?: string, keepPage = false) => {
    const next = new URLSearchParams(searchParams);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page' && !keepPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const selectPriceRange = (range: { min?: number; max?: number }) => {
    const next = new URLSearchParams(searchParams);
    if (range.min === undefined) next.delete('minPrice');
    else next.set('minPrice', String(range.min));
    if (range.max === undefined) next.delete('maxPrice');
    else next.set('maxPrice', String(range.max));
    next.delete('page');
    setSearchParams(next, { replace: true });
  };

  // Fetch products
  const fetchProducts = useCallback(async () => {
    const requestParams = new URLSearchParams(searchParams);
    const requestedCategory = requestParams.get('category') || '';
    const requestedQuery = requestParams.get('q') || '';
    const requestedSort = requestParams.get('sort') || 'createdAt-desc';
    const requestedPriceRange = {
      min: requestParams.has('minPrice') ? Number(requestParams.get('minPrice')) : undefined,
      max: requestParams.has('maxPrice') ? Number(requestParams.get('maxPrice')) : undefined,
    };
    const requestedPage = Math.max(1, Number(requestParams.get('page')) || 1);
    if (requestParams.get('category') && !categories.length) return;
    setLoading(true);
    setError(null);

    try {
      const params: any = {
        page: requestedPage,
        limit: pagination.limit,
        sortBy: requestedSort.startsWith('rating-') ? 'reviews' : requestedSort.split('-')[0],
        sortOrder: requestedSort.split('-')[1] as 'asc' | 'desc',
        status: 'ACTIVE',
      };

      if (requestedCategory) {
        const category = categories.find(item => item.id === requestedCategory || item.slug === requestedCategory);
        if (category) params.categoryId = category.id;
        else {
          setProducts([]);
          setPagination(p => ({ ...p, total: 0, totalPages: 0 }));
          return;
        }
      }
      if (requestedQuery) params.search = requestedQuery;
      if (requestedPriceRange.min !== undefined) params.minPrice = requestedPriceRange.min;
      if (requestedPriceRange.max !== undefined) params.maxPrice = requestedPriceRange.max;
      if (requestParams.get('inStock') === 'true') params.inStock = true;
      if (requestParams.get('featured') === 'true') params.isFeatured = true;
      if (requestParams.get('sale') === 'true') params.maxPrice = requestedPriceRange.max ?? 100;

      const response = await apiClient.products.list(params);

      if (response.data.success) {
        setProducts(response.data.data.data);
        setPagination(p => ({
          ...p,
          total: response.data.data.meta.total,
          totalPages: response.data.data.meta.totalPages,
        }));
      }
    } catch {
      setError('Failed to load products');
    } finally {
      setLoading(false);
    }
  }, [pagination.limit, searchParams, categories]);

  // Fetch categories
  useEffect(() => {
    apiClient.categories.list({ isActive: true, limit: 50 })
      .then(res => {
        if (res.data.success) setCategories(res.data.data.data);
      })
      .catch(console.error);
  }, []);

  // Fetch products when filters change
  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handlePageChange = (page: number) => {
    setPagination(p => ({ ...p, page }));
    updateQuery('page', page > 1 ? String(page) : undefined, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const hasActiveFilters = selectedCategory || priceRange.min !== undefined || priceRange.max !== undefined || inStockOnly || searchQuery;

  if (loading && products.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary-50">
      {/* Page Header */}
      <div className="bg-white border-b border-secondary-200">
        <div className="container-custom py-8 lg:py-12">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div>
              <h1 className="heading-2">Products</h1>
              {searchQuery && <p className="mt-2 text-secondary-600">Search results for <strong>{searchQuery}</strong></p>}
              <p className="text-secondary-600 mt-2">
                {pagination.total > 0
                  ? `Showing ${(pagination.page - 1) * pagination.limit + 1}–${Math.min(pagination.page * pagination.limit, pagination.total)} of ${pagination.total} products`
                  : 'No products found'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => setFiltersOpen(true)} className="lg:hidden">
                <Filter className="w-4 h-4 mr-2" />
                Filters {hasActiveFilters && <span className="ml-1 bg-primary-100 text-primary-700 text-xs px-1.5 py-0.5 rounded">Active</span>}
              </Button>
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => updateQuery('sort', e.target.value === 'createdAt-desc' ? undefined : e.target.value)}
                  className="input pr-10 appearance-none bg-white"
                >
                  {SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary-400 pointer-events-none" />
              </div>
              <Button variant={viewMode === 'grid' ? 'primary' : 'outline'} size="sm" onClick={() => setViewMode('grid')}>
                <Grid className="w-4 h-4" />
              </Button>
              <Button variant={viewMode === 'list' ? 'primary' : 'outline'} size="sm" onClick={() => setViewMode('list')}>
                <List className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Filters (Desktop) */}
      <div className="hidden lg:block">
        <div className="container-custom pt-6">
          <div className="flex gap-8">
            {/* Filters Sidebar */}
            <aside className="w-64 flex-shrink-0">
              <div className="sticky top-24 space-y-6">
                {/* Category Filter */}
                <div>
                  <h3 className="font-semibold text-secondary-900 mb-3">Categories</h3>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="category"
                        checked={!selectedCategory}
                        onChange={() => updateQuery('category')}
                        className="w-4 h-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                      />
                      <span className="text-sm text-secondary-700">All Categories</span>
                    </label>
                    {categories.map(cat => (
                      <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="category"
                          checked={selectedCategory === cat.id || selectedCategory === cat.slug}
                          onChange={() => updateQuery('category', cat.id)}
                          className="w-4 h-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                        />
                        <span className="text-sm text-secondary-700 truncate">{cat.name}</span>
                        <span className="text-xs text-secondary-400 ml-auto">({cat._count?.products || 0})</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Price Range Filter */}
                <div>
                  <h3 className="font-semibold text-secondary-900 mb-3">Price Range</h3>
                  <div className="space-y-2">
                    {PRICE_RANGES.map(range => (
                      <label key={`${range.min}-${range.max}`} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={priceRange.min === range.min && priceRange.max === (range.max ?? undefined)}
                          onChange={() => selectPriceRange({ min: range.min, max: range.max ?? undefined })}
                          className="w-4 h-4 text-primary-600 border-secondary-300 rounded focus:ring-primary-500"
                        />
                        <span className="text-sm text-secondary-700">{range.label}</span>
                      </label>
                    ))}
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <Input
                        type="number"
                        placeholder="Min"
                        value={priceRange.min || ''}
                        onChange={(e) => selectPriceRange({ ...priceRange, min: e.target.value ? parseFloat(e.target.value) : undefined })}
                      />
                      <Input
                        type="number"
                        placeholder="Max"
                        value={priceRange.max || ''}
                        onChange={(e) => selectPriceRange({ ...priceRange, max: e.target.value ? parseFloat(e.target.value) : undefined })}
                      />
                    </div>
                  </div>
                </div>

                {/* In Stock Filter */}
                <div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => updateQuery('inStock', e.target.checked ? 'true' : undefined)}
                      className="w-4 h-4 text-primary-600 border-secondary-300 rounded focus:ring-primary-500"
                    />
                    <span className="text-sm text-secondary-700">In Stock Only</span>
                  </label>
                </div>
              </div>
            </aside>

            {/* Products Grid */}
            <div className="flex-1">
              {/* Active Filters Bar */}
              {(hasActiveFilters || searchQuery) && (
                <div className="flex flex-wrap items-center gap-2 mb-6 p-4 bg-secondary-50 rounded-xl">
                  <span className="text-sm font-medium text-secondary-700">Active filters:</span>
                  <div className="flex flex-wrap gap-2">
                    {searchQuery && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-white border border-secondary-200 rounded-full text-sm">
                        <span>"{searchQuery}"</span>
                        <button onClick={() => updateQuery('q')} className="text-secondary-500 hover:text-secondary-700">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {selectedCategory && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-white border border-secondary-200 rounded-full text-sm">
                        <span>{categories.find(c => c.id === selectedCategory || c.slug === selectedCategory)?.name || selectedCategory}</span>
                        <button onClick={() => updateQuery('category')} className="text-secondary-500 hover:text-secondary-700">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {(priceRange.min !== undefined || priceRange.max !== undefined) && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-white border border-secondary-200 rounded-full text-sm">
                        <span>{priceRange.min !== undefined ? `$${priceRange.min}` : '$0'}–{priceRange.max !== undefined ? `$${priceRange.max}` : 'any'}</span>
                        <button onClick={() => selectPriceRange({})} className="text-secondary-500 hover:text-secondary-700">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {inStockOnly && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-white border border-secondary-200 rounded-full text-sm">
                        <span>In Stock</span>
                        <button onClick={() => updateQuery('inStock')} className="text-secondary-500 hover:text-secondary-700">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {hasActiveFilters && (
                      <button onClick={clearFilters} className="text-sm text-secondary-500 hover:text-secondary-700 ml-2">
                        Clear all
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Products */}
              {error ? (
                <div className="text-center py-16">
                  <p className="text-red-500 mb-4">{error}</p>
                  <Button onClick={fetchProducts} variant="primary">Retry</Button>
                </div>
              ) : products.length === 0 ? (
                <div className="text-center py-16">
                  <svg className="w-16 h-16 text-secondary-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                  </svg>
                  <h3 className="text-lg font-medium text-secondary-900 mb-2">No products found</h3>
                  <p className="text-secondary-500 mb-6">Try adjusting your filters or search terms</p>
                  <Button onClick={clearFilters} variant="primary">Clear Filters</Button>
                </div>
              ) : (
                <>
                  {viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                      {products.map(product => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {products.map(product => (
                        <ProductListCard key={product.id} product={product} />
                      ))}
                    </div>
                  )}

                  {/* Pagination */}
                  {pagination.totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 mt-10">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePageChange(pagination.page - 1)}
                        disabled={pagination.page === 1}
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </Button>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                          let pageNum;
                          if (pagination.totalPages <= 5) {
                            pageNum = i + 1;
                          } else if (pagination.page <= 3) {
                            pageNum = i + 1;
                          } else if (pagination.page >= pagination.totalPages - 2) {
                            pageNum = pagination.totalPages - 4 + i;
                          } else {
                            pageNum = pagination.page - 2 + i;
                          }
                          return (
                            <button
                              key={pageNum}
                              onClick={() => handlePageChange(pageNum)}
                              className={`w-10 h-10 rounded-lg text-sm font-medium transition-colors ${
                                pagination.page === pageNum
                                  ? 'bg-primary-600 text-white'
                                  : 'text-secondary-600 hover:bg-secondary-100'
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePageChange(pagination.page + 1)}
                        disabled={pagination.page === pagination.totalPages}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Filters Modal */}
      <Modal
        isOpen={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filters"
        size="lg"
      >
        <div className="space-y-6">
          {/* Category Filter */}
          <div>
            <h3 className="font-semibold text-secondary-900 mb-3">Categories</h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="mobile-category"
                  checked={!selectedCategory}
                        onChange={() => updateQuery('category')}
                  className="w-4 h-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                />
                <span className="text-sm text-secondary-700">All Categories</span>
              </label>
              {categories.map(cat => (
                <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mobile-category"
                    checked={selectedCategory === cat.id || selectedCategory === cat.slug}
                    onChange={() => updateQuery('category', cat.id)}
                    className="w-4 h-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                  />
                  <span className="text-sm text-secondary-700">{cat.name}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Price Range */}
          <div>
            <h3 className="font-semibold text-secondary-900 mb-3">Price Range</h3>
            <div className="space-y-2">
              {PRICE_RANGES.map(range => (
                <label key={`${range.min}-${range.max}`} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={priceRange.min === range.min && priceRange.max === (range.max ?? undefined)}
                    onChange={() => selectPriceRange({ min: range.min, max: range.max ?? undefined })}
                    className="w-4 h-4 text-primary-600 border-secondary-300 rounded focus:ring-primary-500"
                  />
                  <span className="text-sm text-secondary-700">{range.label}</span>
                </label>
              ))}
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Input type="number" placeholder="Min" value={priceRange.min || ''} onChange={(e) => selectPriceRange({ ...priceRange, min: e.target.value ? parseFloat(e.target.value) : undefined })} />
                <Input type="number" placeholder="Max" value={priceRange.max || ''} onChange={(e) => selectPriceRange({ ...priceRange, max: e.target.value ? parseFloat(e.target.value) : undefined })} />
              </div>
            </div>
          </div>

          {/* In Stock */}
          <div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => updateQuery('inStock', e.target.checked ? 'true' : undefined)}
                className="w-4 h-4 text-primary-600 border-secondary-300 rounded focus:ring-primary-500"
              />
              <span className="text-sm text-secondary-700">In Stock Only</span>
            </label>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-secondary-200">
            <Button variant="outline" className="flex-1" onClick={clearFilters}>Clear All</Button>
            <Button variant="primary" className="flex-1" onClick={() => setFiltersOpen(false)}>Apply Filters</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// Product Card for Grid View
function ProductCard({ product }: { product: any }) {
  return (
    <Link to={`/products/${product.id}`} className="card-hover group">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-secondary-50">
        {product.images[0] && (
          <img
            src={product.images[0].url}
            alt={product.images[0].altText || product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        )}
        {product.compareAtPrice && (
          <span className="absolute top-3 left-3 bg-red-500 text-white text-xs font-medium px-2 py-1 rounded">
            -{Math.round((1 - Number(product.price) / Number(product.compareAtPrice)) * 100)}%
          </span>
        )}
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <button className="w-9 h-9 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg">
            <svg className="w-5 h-5 text-secondary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        </div>
      </div>
      <div className="p-4">
        <p className="text-xs font-medium text-primary-600 uppercase tracking-wide mb-1">{product.category?.name}</p>
        <h3 className="font-semibold text-secondary-900 line-clamp-1 mb-2 group-hover:text-primary-600 transition-colors">{product.name}</h3>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold text-secondary-900">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(product.price))}</span>
          {product.compareAtPrice && (
            <span className="text-sm text-secondary-400 line-through">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(product.compareAtPrice))}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

// Product Card for List View
function ProductListCard({ product }: { product: any }) {
  return (
    <Link to={`/products/${product.id}`} className="card-hover flex gap-4 p-4 group">
      <div className="relative w-32 h-32 flex-shrink-0 rounded-lg overflow-hidden bg-secondary-50">
        {product.images[0] && (
          <img
            src={product.images[0].url}
            alt={product.images[0].altText || product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        )}
        {product.compareAtPrice && (
          <span className="absolute top-2 left-2 bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded">
            -{Math.round((1 - Number(product.price) / Number(product.compareAtPrice)) * 100)}%
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-primary-600 uppercase tracking-wide mb-1">{product.category?.name}</p>
        <h3 className="font-semibold text-secondary-900 line-clamp-1 mb-2 group-hover:text-primary-600 transition-colors">{product.name}</h3>
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold text-secondary-900">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(product.price))}</span>
          {product.compareAtPrice && (
            <span className="text-sm text-secondary-400 line-through">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(product.compareAtPrice))}</span>
          )}
        </div>
      </div>
      <div className="flex items-center">
        <button className="w-9 h-9 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
          <svg className="w-5 h-5 text-secondary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </button>
      </div>
    </Link>
  );
}
