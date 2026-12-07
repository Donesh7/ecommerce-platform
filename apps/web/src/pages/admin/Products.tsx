import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { ProductStatus } from '@ecommerce/shared-types';
import { apiClient } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ImageUploadField } from '../../components/admin/ImageUploadField';

type ProductRow = {
  id: string; sku: string; name: string; slug: string; description?: string; shortDescription?: string;
  price: number | string; compareAtPrice?: number | string | null; cost?: number | string | null;
  weight?: number | string | null; categoryId: string; category?: { name: string };
  status: ProductStatus; isFeatured: boolean; tags: string[]; metaTitle?: string; metaDescription?: string;
  images?: Array<{ url: string; altText?: string; sortOrder?: number; isPrimary?: boolean }>;
  inventory?: { quantity: number; lowStockThreshold: number; trackQuantity: boolean; allowBackorder: boolean };
};

type ProductForm = {
  sku: string; name: string; slug: string; description: string; shortDescription: string; imageUrl: string;
  price: number; compareAtPrice: number; cost: number; weight: number; categoryId: string;
  status: ProductStatus; isFeatured: boolean; tags: string[]; metaTitle: string; metaDescription: string;
  inventory: { quantity: number; lowStockThreshold: number; trackQuantity: boolean; allowBackorder: boolean };
};

const emptyForm = (): ProductForm => ({
  sku: '', name: '', slug: '', description: '', shortDescription: '', imageUrl: '', price: 0, compareAtPrice: 0,
  cost: 0, weight: 0, categoryId: '', status: ProductStatus.DRAFT, isFeatured: false,
  tags: [], metaTitle: '', metaDescription: '',
  inventory: { quantity: 0, lowStockThreshold: 10, trackQuantity: true, allowBackorder: false },
});

const errorMessage = (error: any) => error?.response?.data?.error?.message || 'Something went wrong. Please try again.';

export function AdminProducts() {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ status: '', categoryId: '', search: '' });
  const debouncedSearch = useDebouncedValue(filters.search.trim());
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ limit: 20, total: 0, totalPages: 0 });
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string | number> = { page, limit: pagination.limit, sortBy, sortOrder };
      if (filters.status) params.status = filters.status;
      if (filters.categoryId) params.categoryId = filters.categoryId;
      if (debouncedSearch) params.search = debouncedSearch;
      const response = await apiClient.products.adminList(params);
      const result = response.data.data;
      setProducts(result.data);
      setPagination(current => ({ ...current, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [filters.categoryId, filters.status, debouncedSearch, page, pagination.limit, sortBy, sortOrder]);

  useEffect(() => { void fetchProducts(); }, [fetchProducts]);
  useEffect(() => {
    apiClient.categories.list({ isActive: true, limit: 100 })
      .then(response => setCategories(response.data.data.data))
      .catch(() => setError('Could not load categories. Refresh the page and try again.'));
  }, []);

  const startCreate = () => {
    setEditingProduct(null);
    setForm(emptyForm());
    setFormError('');
    setModalOpen(true);
  };

  const startEdit = (product: ProductRow) => {
    setEditingProduct(product);
    setForm({
      ...emptyForm(), sku: product.sku, name: product.name, slug: product.slug,
      description: product.description || '', shortDescription: product.shortDescription || '',
      imageUrl: product.images?.[0]?.url || '',
      price: Number(product.price), compareAtPrice: Number(product.compareAtPrice) || 0,
      cost: Number(product.cost) || 0, weight: Number(product.weight) || 0,
      categoryId: product.categoryId, status: product.status, isFeatured: product.isFeatured,
      tags: product.tags || [], metaTitle: product.metaTitle || '', metaDescription: product.metaDescription || '',
      inventory: {
        quantity: product.inventory?.quantity ?? 0,
        lowStockThreshold: product.inventory?.lowStockThreshold ?? 10,
        trackQuantity: product.inventory?.trackQuantity ?? true,
        allowBackorder: product.inventory?.allowBackorder ?? false,
      },
    });
    setFormError('');
    setModalOpen(true);
  };

  const updateForm = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (!form.name.trim() || !form.slug.trim() || !form.categoryId || form.price <= 0 || (!editingProduct && !form.sku.trim())) {
      setFormError('Fill in the required fields and enter a price greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const { inventory, ...details } = form;
      const productDetails = {
        ...details,
        compareAtPrice: details.compareAtPrice > 0 ? details.compareAtPrice : undefined,
      };
      const previousImageUrl = editingProduct?.images?.[0]?.url || '';
      const images = form.imageUrl.trim()
        ? [{ url: form.imageUrl.trim(), altText: form.name.trim(), isPrimary: true, sortOrder: 0 }]
        : [];
      if (editingProduct) {
        await apiClient.products.update(editingProduct.id, {
          ...productDetails,
          ...(form.imageUrl.trim() !== previousImageUrl ? { images } : {}),
        });
        await apiClient.products.updateInventory(editingProduct.id, inventory);
      } else {
        await apiClient.products.create({ ...productDetails, inventory, images });
      }
      setModalOpen(false);
      await fetchProducts();
    } catch (requestError) {
      setFormError(errorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteProduct = async (product: ProductRow) => {
    if (!window.confirm(`Delete “${product.name}”? This will hide it from the catalog.`)) return;
    setDeletingId(product.id);
    setError('');
    try {
      await apiClient.products.delete(product.id);
      if (products.length === 1 && page > 1) setPage(current => current - 1);
      else await fetchProducts();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setDeletingId('');
    }
  };

  const changeFilter = (key: keyof typeof filters, value: string) => {
    setFilters(current => ({ ...current, [key]: value }));
    setPage(1);
  };

  const setInventory = (key: keyof ProductForm['inventory'], value: number | boolean) => {
    setForm(current => ({ ...current, inventory: { ...current.inventory, [key]: value } }));
  };

  const formatPrice = (value: number | string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));

  return (
    <main className="min-h-screen bg-secondary-50">
      <div className="container-custom py-8">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div><h1 className="heading-2">Products</h1><p className="mt-1 text-secondary-600">Manage your product catalog</p></div>
          <Button onClick={startCreate} leftIcon={<Plus className="h-4 w-4" />}>Add Product</Button>
        </div>

        <section className="mb-6 rounded-2xl border border-secondary-200 bg-white p-5">
          <div className="flex flex-col gap-4 lg:flex-row">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
              <input className="input pl-10" aria-label="Search products" placeholder="Search products..." value={filters.search} onChange={event => changeFilter('search', event.target.value)} />
            </label>
            <select className="input lg:w-48" aria-label="Filter by status" value={filters.status} onChange={event => changeFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {Object.values(ProductStatus).map(status => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
            </select>
            <select className="input lg:w-56" aria-label="Filter by category" value={filters.categoryId} onChange={event => changeFilter('categoryId', event.target.value)}>
              <option value="">All categories</option>
              {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </div>
        </section>

        {error && <div role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        <section className="overflow-hidden rounded-2xl border border-secondary-200 bg-white">
          {loading ? <div className="p-12 text-center"><LoadingSpinner size="lg" /></div> : products.length === 0 ? (
            <div className="p-12 text-center"><h2 className="mb-2 text-lg font-semibold">No products found</h2><p className="mb-5 text-secondary-500">Try changing your filters or add a product.</p><Button onClick={startCreate}>Add Product</Button></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-secondary-50 text-xs uppercase text-secondary-500"><tr>
                  <th className="px-6 py-3">Product</th><th className="px-6 py-3">Category</th>
                  <th className="px-6 py-3"><button type="button" onClick={() => { setSortBy('price'); setSortOrder(value => value === 'asc' ? 'desc' : 'asc'); }}>Price {sortBy === 'price' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}</button></th>
                  <th className="px-6 py-3">Stock</th><th className="px-6 py-3">Status</th><th className="px-6 py-3 text-right">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-secondary-200">
                  {products.map(product => <tr key={product.id} className="hover:bg-secondary-50">
                    <td className="px-6 py-4"><div className="flex items-center gap-3">
                      {product.images?.[0] ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} className="h-12 w-12 rounded-lg bg-secondary-100 object-cover" /> : <div className="h-12 w-12 rounded-lg bg-secondary-100" />}
                      <div><p className="font-medium text-secondary-900">{product.name}</p><p className="text-sm text-secondary-500">{product.sku}</p></div>
                    </div></td>
                    <td className="px-6 py-4 text-sm text-secondary-600">{product.category?.name || 'Uncategorized'}</td>
                    <td className="px-6 py-4 font-semibold">{formatPrice(product.price)}</td>
                    <td className="px-6 py-4">{product.inventory?.quantity ?? 0}</td>
                    <td className="px-6 py-4"><span className="rounded-full bg-secondary-100 px-2.5 py-1 text-xs font-medium">{product.status.replace(/_/g, ' ')}</span></td>
                    <td className="px-6 py-4"><div className="flex justify-end gap-2">
                      <button type="button" onClick={() => startEdit(product)} aria-label={`Edit ${product.name}`} className="rounded-lg p-2 text-secondary-500 hover:bg-secondary-100"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => void deleteProduct(product)} disabled={deletingId === product.id} aria-label={`Delete ${product.name}`} className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                    </div></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
          )}
          {pagination.totalPages > 1 && <div className="flex items-center justify-between border-t border-secondary-200 px-6 py-4 text-sm text-secondary-600">
            <span>Showing {(page - 1) * pagination.limit + 1}–{Math.min(page * pagination.limit, pagination.total)} of {pagination.total}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" aria-label="Previous page" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="self-center">Page {page} of {pagination.totalPages}</span>
              <Button variant="outline" size="sm" aria-label="Next page" disabled={page >= pagination.totalPages || loading} onClick={() => setPage(current => current + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>}
        </section>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editingProduct ? 'Edit Product' : 'Add Product'} size="full">
        <form onSubmit={saveProduct} className="space-y-5">
          {formError && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</div>}
          <div className="grid gap-4 md:grid-cols-2">
            {!editingProduct && <label className="label">SKU *<input className="input mt-1" required maxLength={50} value={form.sku} onChange={event => updateForm('sku', event.target.value.toUpperCase())} /></label>}
            <label className="label">Name *<input className="input mt-1" required maxLength={200} value={form.name} onChange={event => updateForm('name', event.target.value)} /></label>
            <label className="label">Slug *<input className="input mt-1" required value={form.slug} onChange={event => updateForm('slug', event.target.value)} /></label>
            <label className="label">Category *<select className="input mt-1" required value={form.categoryId} onChange={event => updateForm('categoryId', event.target.value)}><option value="">Select category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="label">Price *<input className="input mt-1" type="number" min="0.01" step="0.01" required value={form.price || ''} onChange={event => updateForm('price', Number(event.target.value))} /></label>
            <label className="label">Compare at price<input className="input mt-1" type="number" min="0" step="0.01" value={form.compareAtPrice || ''} onChange={event => updateForm('compareAtPrice', Number(event.target.value))} /></label>
            <label className="label">Cost<input className="input mt-1" type="number" min="0" step="0.01" value={form.cost || ''} onChange={event => updateForm('cost', Number(event.target.value))} /></label>
            <label className="label">Weight<input className="input mt-1" type="number" min="0" step="0.01" value={form.weight || ''} onChange={event => updateForm('weight', Number(event.target.value))} /></label>
            <label className="label">Status<select className="input mt-1" value={form.status} onChange={event => updateForm('status', event.target.value as ProductStatus)}>{Object.values(ProductStatus).map(status => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}</select></label>
            <label className="label">Tags (comma separated)<input className="input mt-1" value={form.tags.join(', ')} onChange={event => updateForm('tags', event.target.value.split(',').map(tag => tag.trim()).filter(Boolean))} /></label>
            <label className="label md:col-span-2">Short description<textarea className="input mt-1" maxLength={500} rows={2} value={form.shortDescription} onChange={event => updateForm('shortDescription', event.target.value)} /></label>
            <label className="label md:col-span-2">Description<textarea className="input mt-1" maxLength={5000} rows={4} value={form.description} onChange={event => updateForm('description', event.target.value)} /></label>
            <ImageUploadField label="Product image" value={form.imageUrl} onChange={imageUrl => updateForm('imageUrl', imageUrl)} />
            <label className="label">Meta title<input className="input mt-1" maxLength={100} value={form.metaTitle} onChange={event => updateForm('metaTitle', event.target.value)} /></label>
            <label className="label">Meta description<input className="input mt-1" maxLength={300} value={form.metaDescription} onChange={event => updateForm('metaDescription', event.target.value)} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-6 border-t border-secondary-200 pt-4">
            <label className="label">Stock quantity<input className="input mt-1 w-32" type="number" min="0" value={form.inventory.quantity} onChange={event => setInventory('quantity', Number(event.target.value))} /></label>
            <label className="label">Low stock alert<input className="input mt-1 w-32" type="number" min="0" value={form.inventory.lowStockThreshold} onChange={event => setInventory('lowStockThreshold', Number(event.target.value))} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isFeatured} onChange={event => updateForm('isFeatured', event.target.checked)} />Featured</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.inventory.trackQuantity} onChange={event => setInventory('trackQuantity', event.target.checked)} />Track quantity</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.inventory.allowBackorder} onChange={event => setInventory('allowBackorder', event.target.checked)} />Allow backorders</label>
          </div>
          <div className="flex justify-end gap-3 border-t border-secondary-200 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>{editingProduct ? 'Save changes' : 'Create product'}</Button>
          </div>
        </form>
      </Modal>
    </main>
  );
}

export default AdminProducts;
