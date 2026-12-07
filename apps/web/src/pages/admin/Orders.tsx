import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../services/api';
import { useToast } from '../../components/Toast';

type RefundRequest = {
  id: string;
  amount: number | string;
  currency?: string;
  reason: string;
  status: string;
  createdAt: string;
  order: { id: string; orderNumber: string; status: string; user: { email: string; firstName: string; lastName: string } };
  payment: { provider: string; status: string; currency: string };
};

export function AdminOrders() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyRefundId, setBusyRefundId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [orderResponse, refundResponse] = await Promise.all([
        apiClient.orders.adminList({ page: 1, limit: 50 }),
        apiClient.orders.listRefundRequests({ page: 1, limit: 50 }),
      ]);
      setOrders(orderResponse.data.data.data || []);
      setRefunds(refundResponse.data.data.data || []);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not load order administration data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const reviewRefund = async (refund: RefundRequest, action: 'APPROVE' | 'REJECT') => {
    let reason: string | undefined;
    if (action === 'REJECT') {
      reason = window.prompt('Enter a reason for rejecting this refund:')?.trim();
      if (!reason) return;
    }
    setBusyRefundId(refund.id);
    try {
      await apiClient.orders.reviewRefund(refund.id, action, reason);
      showToast({ type: 'success', title: action === 'APPROVE' ? 'Refund approved' : 'Refund rejected' });
      await load();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Could not review refund', message: err.response?.data?.error?.message || 'Please try again.' });
    } finally {
      setBusyRefundId('');
    }
  };

  return (
    <section className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-secondary-900">Orders</h1>
        <p className="mt-1 text-secondary-600">Review customer orders and process locally simulated refund requests.</p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</p>}
      {loading ? <p className="text-secondary-600">Loading order data…</p> : (
        <>
          <div className="overflow-x-auto rounded-xl border border-secondary-200 bg-white">
            <h2 className="border-b px-5 py-4 text-lg font-semibold">Recent orders</h2>
            <table className="min-w-full divide-y divide-secondary-200 text-left text-sm">
              <thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Total</th></tr></thead>
              <tbody className="divide-y divide-secondary-100">
                {orders.map((order) => <tr key={order.id}>
                  <td className="px-5 py-3 font-medium">{order.orderNumber}</td>
                  <td className="px-5 py-3">{order.user?.email || '—'}</td>
                  <td className="px-5 py-3">{new Date(order.createdAt).toLocaleDateString()}</td>
                  <td className="px-5 py-3">{order.status}</td>
                  <td className="px-5 py-3">{order.currency} {Number(order.total).toFixed(2)}</td>
                </tr>)}
                {!orders.length && <tr><td colSpan={5} className="px-5 py-8 text-center text-secondary-500">No orders found.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-secondary-200 bg-white">
            <h2 className="border-b px-5 py-4 text-lg font-semibold">Refund requests</h2>
            <table className="min-w-full divide-y divide-secondary-200 text-left text-sm">
              <thead className="bg-secondary-50 text-secondary-600"><tr><th className="px-5 py-3">Order</th><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Reason</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Actions</th></tr></thead>
              <tbody className="divide-y divide-secondary-100">
                {refunds.map((refund) => <tr key={refund.id}>
                  <td className="px-5 py-3 font-medium">{refund.order.orderNumber}</td>
                  <td className="px-5 py-3">{refund.order.user.firstName} {refund.order.user.lastName}<br/><span className="text-xs text-secondary-500">{refund.order.user.email}</span></td>
                  <td className="px-5 py-3">{refund.payment.currency} {Number(refund.amount).toFixed(2)}</td>
                  <td className="max-w-xs px-5 py-3">{refund.reason}</td>
                  <td className="px-5 py-3">{refund.status}</td>
                  <td className="whitespace-nowrap px-5 py-3">
                    {refund.status === 'PENDING' ? <div className="flex gap-2">
                      <button className="rounded bg-green-600 px-3 py-1.5 font-medium text-white disabled:opacity-50" disabled={!!busyRefundId} onClick={() => void reviewRefund(refund, 'APPROVE')}>{busyRefundId === refund.id ? 'Saving…' : 'Approve'}</button>
                      <button className="rounded border border-secondary-300 px-3 py-1.5 font-medium disabled:opacity-50" disabled={!!busyRefundId} onClick={() => void reviewRefund(refund, 'REJECT')}>Reject</button>
                    </div> : '—'}
                  </td>
                </tr>)}
                {!refunds.length && <tr><td colSpan={6} className="px-5 py-8 text-center text-secondary-500">No refund requests.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default AdminOrders;
