import { useEffect, useState } from 'react';
import { apiClient } from '../../services/api';
import { formatPrice } from '../../utils/currency';

type Overview = {
  summary: { revenue: number; periodOrders: number; totalOrders: number; customers: number; activeProducts: number; pendingOrders: number };
  dailySales: { date: string; revenue: number; orders: number }[];
  topProducts: { productId: string; name: string; unitsSold: number; revenue: number }[];
};

export function AdminAnalytics() {
  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiClient.analytics.overview(days).then((response) => {
      if (active) setOverview(response.data.data);
    }).catch((err: any) => {
      if (active) setError(err.response?.data?.error?.message || 'Could not load analytics.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [days]);

  const summary = overview?.summary;
  const maxRevenue = Math.max(1, ...(overview?.dailySales.map((day) => day.revenue) || [1]));
  const metricCards = [
    ['Captured revenue', formatPrice(Number(summary?.revenue || 0))],
    [`Orders (${days} days)`, summary?.periodOrders ?? '—'],
    ['All orders', summary?.totalOrders ?? '—'],
    ['Customers', summary?.customers ?? '—'],
    ['Active products', summary?.activeProducts ?? '—'],
    ['Orders to process', summary?.pendingOrders ?? '—'],
  ];

  return (
    <section className="container-custom min-h-[60vh] space-y-8 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="heading-2">Store analytics</h1><p className="mt-2 text-secondary-600">Sales and order activity from the store database.</p></div><label className="text-sm font-medium">Reporting period<select className="input ml-2" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label></header>
      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
      {loading ? <p className="text-secondary-600">Loading analytics…</p> : <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{metricCards.map(([label, value]) => <div key={label} className="rounded-xl border border-secondary-200 bg-white p-5"><p className="text-sm text-secondary-600">{label}</p><p className="mt-2 text-2xl font-semibold text-secondary-900">{value}</p></div>)}</div>
        <div className="rounded-xl border border-secondary-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Daily captured sales</h2>
          <div className="mt-5 flex h-56 items-end gap-1 overflow-x-auto border-b border-secondary-200 pb-2">
            {overview?.dailySales.map((day) => <div key={day.date} className="group flex h-full min-w-5 flex-1 flex-col justify-end" title={`${day.date}: ${formatPrice(day.revenue)} · ${day.orders} orders`}><div className="w-full rounded-t bg-primary-500 group-hover:bg-primary-700" style={{ height: `${Math.max(day.revenue ? 4 : 0, day.revenue / maxRevenue * 100)}%` }} /><span className="mt-1 -rotate-45 origin-top-left text-[9px] text-secondary-500">{new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></div>)}
          </div>
          {!overview?.dailySales.some((day) => day.revenue > 0) && <p className="mt-4 text-sm text-secondary-500">No captured sales in this period.</p>}
        </div>
        <div className="overflow-x-auto rounded-xl border border-secondary-200 bg-white">
          <h2 className="border-b px-5 py-4 text-lg font-semibold">Top products by units sold</h2>
          <table className="min-w-full divide-y divide-secondary-200 text-left text-sm"><thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Units</th><th className="px-4 py-3">Captured revenue</th></tr></thead><tbody className="divide-y divide-secondary-100">{overview?.topProducts.map((product) => <tr key={product.productId}><td className="px-4 py-3">{product.name}</td><td className="px-4 py-3">{product.unitsSold}</td><td className="px-4 py-3">{formatPrice(product.revenue)}</td></tr>)}{!overview?.topProducts.length && <tr><td colSpan={3} className="px-4 py-8 text-center text-secondary-500">No captured sales to rank yet.</td></tr>}</tbody></table>
        </div>
      </>}
    </section>
  );
}

export default AdminAnalytics;
