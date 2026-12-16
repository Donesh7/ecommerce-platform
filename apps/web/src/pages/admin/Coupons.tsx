import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../services/api';
import { formatPrice } from '../../utils/currency';
import { useToast } from '../../components/Toast';
import { Button } from '../../components/ui/Button';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

type CouponRecord = {
  id: string; code: string; type: string; value: number | string; description?: string | null;
  minOrderAmount?: number | string | null; maxDiscountAmount?: number | string | null;
  usageLimit?: number | null; usageCount: number; userUsageLimit?: number | null;
  startsAt: string; expiresAt: string; isActive: boolean;
};

type CouponForm = {
  code: string; type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING'; value: string; description: string;
  minOrderAmount: string; maxDiscountAmount: string; usageLimit: string; userUsageLimit: string;
  startsAt: string; expiresAt: string; isActive: boolean;
};

const emptyForm = (): CouponForm => ({
  code: '', type: 'PERCENTAGE', value: '', description: '', minOrderAmount: '', maxDiscountAmount: '',
  usageLimit: '', userUsageLimit: '', startsAt: new Date().toISOString().slice(0, 16),
  expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16), isActive: true,
});

export function AdminCoupons() {
  const { showToast } = useToast();
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim());
  const [form, setForm] = useState<CouponForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.coupons.listAdmin({ page: 1, limit: 100, search: debouncedSearch || undefined });
      setCoupons(response.data.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not load coupons.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => { void load(); }, [load]);

  const startEdit = (coupon: CouponRecord) => {
    setEditingId(coupon.id);
    setForm({
      code: coupon.code, type: coupon.type as CouponForm['type'], value: String(coupon.value), description: coupon.description || '',
      minOrderAmount: coupon.minOrderAmount == null ? '' : String(coupon.minOrderAmount),
      maxDiscountAmount: coupon.maxDiscountAmount == null ? '' : String(coupon.maxDiscountAmount),
      usageLimit: coupon.usageLimit == null ? '' : String(coupon.usageLimit),
      userUsageLimit: coupon.userUsageLimit == null ? '' : String(coupon.userUsageLimit),
      startsAt: new Date(coupon.startsAt).toISOString().slice(0, 16), expiresAt: new Date(coupon.expiresAt).toISOString().slice(0, 16), isActive: coupon.isActive,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        code: form.code.trim().toUpperCase(), type: form.type, value: form.type === 'FREE_SHIPPING' ? 0 : Number(form.value),
        description: form.description.trim() || undefined, minOrderAmount: form.minOrderAmount ? Number(form.minOrderAmount) : undefined,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : undefined,
        usageLimit: form.usageLimit ? Number(form.usageLimit) : undefined,
        userUsageLimit: form.userUsageLimit ? Number(form.userUsageLimit) : undefined,
        startsAt: new Date(form.startsAt).toISOString(), expiresAt: new Date(form.expiresAt).toISOString(), isActive: form.isActive,
      };
      if (editingId) await apiClient.coupons.update(editingId, payload);
      else await apiClient.coupons.create(payload);
      showToast({ type: 'success', title: editingId ? 'Coupon updated' : 'Coupon created' });
      setForm(emptyForm());
      setEditingId(null);
      await load();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Could not save coupon', message: err.response?.data?.error?.message || 'Check the values and try again.' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (coupon: CouponRecord) => {
    if (!window.confirm(`Delete coupon ${coupon.code}?`)) return;
    try {
      await apiClient.coupons.delete(coupon.id);
      showToast({ type: 'success', title: 'Coupon deleted' });
      await load();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Could not delete coupon', message: err.response?.data?.error?.message || 'Please try again.' });
    }
  };

  const set = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <section className="container-custom min-h-[60vh] space-y-8 py-10">
      <header><h1 className="heading-2">Coupons</h1><p className="mt-2 text-secondary-600">Create and manage promotion codes, limits, and active dates.</p></header>
      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}

      <form className="space-y-5 rounded-xl border border-secondary-200 bg-white p-5" onSubmit={(event) => void save(event)}>
        <h2 className="text-lg font-semibold">{editingId ? `Edit ${form.code}` : 'Create coupon'}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="label">Code<input className="input mt-1" required minLength={3} maxLength={30} value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} /></label>
          <label className="label">Type<select className="input mt-1" value={form.type} onChange={(e) => set('type', e.target.value as CouponForm['type'])}><option value="PERCENTAGE">Percentage</option><option value="FIXED_AMOUNT">Fixed amount</option><option value="FREE_SHIPPING">Free shipping</option></select></label>
          <label className="label">{form.type === 'PERCENTAGE' ? 'Discount percent' : 'Discount amount'}<input className="input mt-1" required disabled={form.type === 'FREE_SHIPPING'} type="number" min="0.01" step="0.01" value={form.type === 'FREE_SHIPPING' ? '0' : form.value} onChange={(e) => set('value', e.target.value)} /></label>
          <label className="label sm:col-span-2">Description<input className="input mt-1" maxLength={500} value={form.description} onChange={(e) => set('description', e.target.value)} /></label>
          <label className="label">Minimum order<input className="input mt-1" type="number" min="0" step="0.01" value={form.minOrderAmount} onChange={(e) => set('minOrderAmount', e.target.value)} /></label>
          <label className="label">Maximum discount<input className="input mt-1" type="number" min="0" step="0.01" value={form.maxDiscountAmount} onChange={(e) => set('maxDiscountAmount', e.target.value)} /></label>
          <label className="label">Total uses limit<input className="input mt-1" type="number" min="1" step="1" value={form.usageLimit} onChange={(e) => set('usageLimit', e.target.value)} /></label>
          <label className="label">Uses per customer<input className="input mt-1" type="number" min="1" step="1" value={form.userUsageLimit} onChange={(e) => set('userUsageLimit', e.target.value)} /></label>
          <label className="label">Starts at<input className="input mt-1" type="datetime-local" required value={form.startsAt} onChange={(e) => set('startsAt', e.target.value)} /></label>
          <label className="label">Expires at<input className="input mt-1" type="datetime-local" required value={form.expiresAt} onChange={(e) => set('expiresAt', e.target.value)} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />Active</label>
        </div>
        <div className="flex gap-3"><Button type="submit" loading={saving}>{editingId ? 'Save changes' : 'Create coupon'}</Button>{editingId && <Button type="button" variant="outline" onClick={() => { setEditingId(null); setForm(emptyForm()); }}>Cancel</Button>}</div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-secondary-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><h2 className="text-lg font-semibold">Promotion codes</h2><input className="input max-w-sm" placeholder="Search code or description" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <table className="min-w-full divide-y divide-secondary-200 text-left text-sm">
          <thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-4 py-3">Code</th><th className="px-4 py-3">Discount</th><th className="px-4 py-3">Usage</th><th className="px-4 py-3">Validity</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-secondary-100">
            {coupons.map((coupon) => <tr key={coupon.id}>
              <td className="px-4 py-3"><strong>{coupon.code}</strong><br/><span className="text-xs text-secondary-500">{coupon.description}</span></td>
              <td className="px-4 py-3">{coupon.type === 'PERCENTAGE' ? `${coupon.value}%` : coupon.type === 'FREE_SHIPPING' ? 'Free shipping' : formatPrice(coupon.value)}</td>
              <td className="px-4 py-3">{coupon.usageCount}{coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}</td>
              <td className="whitespace-nowrap px-4 py-3">{new Date(coupon.startsAt).toLocaleDateString()} – {new Date(coupon.expiresAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">{coupon.isActive ? 'Active' : 'Inactive'}</td>
              <td className="whitespace-nowrap px-4 py-3"><button className="mr-3 text-primary-700 hover:underline" onClick={() => startEdit(coupon)}>Edit</button><button className="text-red-700 hover:underline" onClick={() => void remove(coupon)}>Delete</button></td>
            </tr>)}
            {!loading && !coupons.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-secondary-500">No coupons found.</td></tr>}
            {loading && <tr><td colSpan={6} className="px-4 py-8 text-center text-secondary-500">Loading coupons…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default AdminCoupons;
