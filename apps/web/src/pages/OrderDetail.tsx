import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../services/api';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useToast } from '../components/Toast';
import { formatPrice } from '../utils/currency';
import { ProductImage } from '../components/ProductImage';

export function OrderDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const load = () => apiClient.orders.get(id).then(response => setOrder(response.data.data.order)).catch(err => setError(err?.response?.data?.error?.message || 'Could not load this order.')).finally(() => setLoading(false));
  useEffect(() => { void load(); }, [id]);
  const cancelOrder = async () => {
    setCancelling(true);
    try { await apiClient.orders.cancel(id, 'Cancelled by customer'); showToast({ type: 'success', title: 'Order cancelled' }); await load(); }
    catch (err: any) { showToast({ type: 'error', title: 'Could not cancel order', message: err?.response?.data?.error?.message || 'Please try again.' }); }
    finally { setCancelling(false); }
  };
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" /></div>;
  if (error || !order) return <main className="container-custom py-12"><p role="alert" className="text-red-600">{error || 'Order not found.'}</p><Button className="mt-4" onClick={() => navigate('/account/orders')}>Back to orders</Button></main>;
  const shipping = order.shippingAddress || {};
  return <main className="container-custom min-h-[60vh] py-10"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-green-700">Order placed successfully</p><h1 className="heading-2">{order.orderNumber}</h1><p className="mt-2 text-secondary-600">{new Date(order.createdAt).toLocaleString()} · {order.status} · Payment {order.paymentStatus}</p></div><Link className="btn-outline" to="/account/orders">All orders</Link></div>
    <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]"><section className="space-y-3">{order.items?.map((item: any) => <div key={item.id} className="flex items-center gap-4 rounded-xl border bg-white p-4"><Link to={`/products/${item.product?.id}`} className="h-16 w-16 shrink-0 overflow-hidden rounded bg-secondary-100">{item.product?.images?.[0]?.url && <ProductImage src={item.product.images[0].url} className="h-full w-full object-cover" alt={item.productName}/>}</Link><div className="min-w-0 flex-1"><Link to={`/products/${item.product?.id}`} className="font-medium hover:text-primary-600">{item.productName}</Link><p className="text-sm text-secondary-500">Qty {item.quantity}</p></div><strong>{formatPrice(item.totalPrice)}</strong></div>)}</section>
    <aside className="h-fit rounded-xl border bg-white p-5"><h2 className="font-semibold">Order summary</h2><dl className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPrice(order.subtotal)}</dd></div><div className="flex justify-between"><dt>Shipping</dt><dd>{formatPrice(order.shippingAmount)}</dd></div><div className="flex justify-between border-t pt-3 text-base font-semibold"><dt>Total</dt><dd>{formatPrice(order.total)}</dd></div></dl><h3 className="mt-6 font-semibold">Ship to</h3><p className="mt-2 text-sm text-secondary-600">{shipping.firstName} {shipping.lastName}<br/>{shipping.street}<br/>{shipping.city}, {shipping.state} {shipping.postalCode}<br/>{shipping.country}</p>{['PENDING','CONFIRMED','PROCESSING'].includes(order.status) && <Button variant="outline" className="mt-6 w-full" loading={cancelling} onClick={() => void cancelOrder()}>Cancel order</Button>}</aside></div>
  </main>;
}
export default OrderDetail;
