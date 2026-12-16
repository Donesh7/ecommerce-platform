import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../services/api';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { formatPrice } from '../utils/currency';

export function Orders() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    apiClient.orders.list({ limit: 50 }).then(response => setOrders(response.data.data.data || []))
      .catch(err => setError(err?.response?.data?.error?.message || 'Could not load your orders.'))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" /></div>;
  return <main className="container-custom min-h-[60vh] py-10"><h1 className="heading-2">My Orders</h1>
    {error ? <p role="alert" className="mt-6 text-red-600">{error}</p> : orders.length === 0 ? <div className="mt-8 rounded-xl border bg-white p-10 text-center"><p className="text-secondary-600">You haven’t placed an order yet.</p><Link to="/products" className="btn-primary mt-4 inline-flex">Start shopping</Link></div> :
      <div className="mt-6 space-y-4">{orders.map(order => <Link key={order.id} to={`/account/orders/${order.id}`} className="block rounded-xl border border-secondary-200 bg-white p-5 hover:border-primary-300"><div className="flex flex-wrap justify-between gap-2"><strong>Order {order.orderNumber}</strong><span className="text-sm text-secondary-500">{new Date(order.createdAt).toLocaleDateString()}</span></div><div className="mt-3 flex flex-wrap justify-between gap-2 text-sm"><span>{order.items?.length || 0} items · {order.status}</span><strong>{formatPrice(order.total)}</strong></div></Link>)}</div>}
  </main>;
}
export default Orders;
