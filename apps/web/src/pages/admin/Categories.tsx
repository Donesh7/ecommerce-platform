import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Modal } from '../../components/ui/Modal';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { ImageUploadField } from '../../components/admin/ImageUploadField';

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  parentId?: string | null;
  parent?: { id: string; name: string } | null;
  isActive: boolean;
  sortOrder: number;
  _count?: { products: number; children: number };
};

type CategoryForm = {
  name: string;
  slug: string;
  description: string;
  image: string;
  parentId: string;
  isActive: boolean;
  sortOrder: number;
};

const emptyForm = (): CategoryForm => ({ name: '', slug: '', description: '', image: '', parentId: '', isActive: true, sortOrder: 0 });
const slugify = (value: string) => value.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const errorMessage = (error: any) => error?.response?.data?.error?.message || 'Something went wrong. Please try again.';

export function AdminCategories() {
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ limit: 50, total: 0, totalPages: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryRow | null>(null);
  const [form, setForm] = useState<CategoryForm>(emptyForm);
  const [slugEdited, setSlugEdited] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.categories.list({
        page,
        limit: pagination.limit,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(activeFilter ? { isActive: activeFilter === 'active' } : {}),
      });
      const result = response.data.data;
      setCategories(result.data);
      setPagination(current => ({ ...current, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [activeFilter, page, pagination.limit, debouncedSearch]);

  useEffect(() => { void fetchCategories(); }, [fetchCategories]);

  const startCreate = () => {
    setEditingCategory(null);
    setForm(emptyForm());
    setSlugEdited(false);
    setFormError('');
    setModalOpen(true);
  };

  const startEdit = (category: CategoryRow) => {
    setEditingCategory(category);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description || '',
      image: category.image || '',
      parentId: category.parentId || '',
      isActive: category.isActive,
      sortOrder: category.sortOrder,
    });
    setSlugEdited(true);
    setFormError('');
    setModalOpen(true);
  };

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const details = {
      name: form.name.trim(),
      slug: form.slug.trim(),
      description: form.description.trim() || undefined,
      image: form.image.trim() || null,
      isActive: form.isActive,
      sortOrder: form.sortOrder,
    };
    if (!details.name || !details.slug) {
      setFormError('Enter a category name and URL slug.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingCategory) {
        await apiClient.categories.update(editingCategory.id, { ...details, parentId: form.parentId || null });
      } else {
        await apiClient.categories.create({ ...details, ...(form.parentId ? { parentId: form.parentId } : {}) });
      }
      setModalOpen(false);
      await fetchCategories();
    } catch (requestError) {
      setFormError(errorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };

  const deleteCategory = async (category: CategoryRow) => {
    if (!window.confirm(`Delete “${category.name}”? Categories with products or subcategories cannot be deleted.`)) return;
    setDeletingId(category.id);
    setError('');
    try {
      await apiClient.categories.delete(category.id);
      if (categories.length === 1 && page > 1) setPage(current => current - 1);
      else await fetchCategories();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setDeletingId('');
    }
  };

  const changeFilter = (update: () => void) => {
    update();
    setPage(1);
  };

  return (
    <main className="min-h-screen bg-secondary-50">
      <div className="container-custom py-8">
        <Link to="/admin" className="mb-5 inline-flex items-center gap-2 text-sm text-primary-600 hover:underline">
          <ArrowLeft className="h-4 w-4" /> Admin dashboard
        </Link>
        <div className="mb-8 flex items-center justify-between gap-4">
          <div><h1 className="heading-2">Categories</h1><p className="mt-1 text-secondary-600">Organize products into catalog categories</p></div>
          <Button onClick={startCreate} leftIcon={<Plus className="h-4 w-4" />}>Add Category</Button>
        </div>

        <section className="mb-6 rounded-2xl border border-secondary-200 bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary-400" />
              <input className="input pl-10" aria-label="Search categories" placeholder="Search categories..." value={search} onChange={event => changeFilter(() => setSearch(event.target.value))} />
            </label>
            <select className="input sm:w-48" aria-label="Filter by status" value={activeFilter} onChange={event => changeFilter(() => setActiveFilter(event.target.value))}>
              <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
          </div>
        </section>

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
        <section className="overflow-hidden rounded-2xl border border-secondary-200 bg-white">
          {loading ? <div className="p-12 text-center"><LoadingSpinner size="lg" /></div> : categories.length === 0 ? (
            <div className="p-12 text-center"><h2 className="mb-2 text-lg font-semibold">No categories found</h2><p className="mb-5 text-secondary-500">Try another search or create a category.</p><Button onClick={startCreate}>Add Category</Button></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-secondary-50 text-xs uppercase text-secondary-500"><tr>
                  <th className="px-6 py-3">Category</th><th className="px-6 py-3">Parent</th><th className="px-6 py-3">Products</th>
                  <th className="px-6 py-3">Subcategories</th><th className="px-6 py-3">Status</th><th className="px-6 py-3 text-right">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-secondary-200">
                  {categories.map(category => <tr key={category.id} className="hover:bg-secondary-50">
                    <td className="px-6 py-4"><p className="font-medium text-secondary-900">{category.name}</p><p className="text-sm text-secondary-500">/{category.slug}</p></td>
                    <td className="px-6 py-4 text-sm text-secondary-600">{category.parent?.name || '—'}</td>
                    <td className="px-6 py-4 text-sm text-secondary-600">{category._count?.products ?? 0}</td>
                    <td className="px-6 py-4 text-sm text-secondary-600">{category._count?.children ?? 0}</td>
                    <td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${category.isActive ? 'bg-green-100 text-green-800' : 'bg-secondary-100 text-secondary-700'}`}>{category.isActive ? 'Active' : 'Inactive'}</span></td>
                    <td className="px-6 py-4"><div className="flex justify-end gap-2">
                      <button type="button" aria-label={`Edit ${category.name}`} onClick={() => startEdit(category)} className="rounded-lg p-2 text-secondary-500 hover:bg-secondary-100"><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label={`Delete ${category.name}`} disabled={deletingId === category.id} onClick={() => void deleteCategory(category)} className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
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

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editingCategory ? 'Edit Category' : 'Add Category'}>
        <form onSubmit={saveCategory} className="space-y-4">
          {formError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
          <label className="label">Name *<input className="input mt-1" required maxLength={100} value={form.name} onChange={event => {
            const name = event.target.value;
            setForm(current => ({ ...current, name, ...(!slugEdited ? { slug: slugify(name) } : {}) }));
          }} /></label>
          <label className="label">URL slug *<input className="input mt-1" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={form.slug} onChange={event => {
            setSlugEdited(true);
            setForm(current => ({ ...current, slug: slugify(event.target.value) }));
          }} /></label>
          <label className="label">Description<textarea className="input mt-1" rows={3} maxLength={500} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} /></label>
          <ImageUploadField label="Category image" value={form.image} onChange={image => setForm(current => ({ ...current, image }))} />
          <label className="label">Parent category<select className="input mt-1" value={form.parentId} onChange={event => setForm(current => ({ ...current, parentId: event.target.value }))}>
            <option value="">No parent (top level)</option>
            {categories.filter(category => category.id !== editingCategory?.id).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select></label>
          <label className="label">Sort order<input className="input mt-1" type="number" min="0" step="1" value={form.sortOrder} onChange={event => setForm(current => ({ ...current, sortOrder: Number(event.target.value) }))} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} />Category is active</label>
          <div className="flex justify-end gap-3 border-t border-secondary-200 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>{editingCategory ? 'Save changes' : 'Create category'}</Button>
          </div>
        </form>
      </Modal>
    </main>
  );
}

export default AdminCategories;
