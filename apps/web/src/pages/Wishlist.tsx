import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import { apiClient } from '../services/api';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui/Button';
import { formatPrice } from '../utils/currency';
import { ProductImage } from '../components/ProductImage';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

type WishlistItem = { id: string; product: { id: string; name: string; slug: string; price: number | string; images: Array<{ url: string; altText?: string }> } };

export function Wishlist() {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { showToast } = useToast();

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiClient.wishlist.list();
      setItems(response.data.data.wishlist || []);
    } catch (requestError: any) {
      setError(requestError?.response?.data?.error?.message || 'Sign in to view your wishlist.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadWishlist(); }, [loadWishlist]);

  const removeItem = async (productId: string) => {
    try {
      await apiClient.wishlist.remove(productId);
      setItems(current => current.filter(item => item.product.id !== productId));
      showToast({ type: 'success', title: 'Removed', message: 'Product removed from your wishlist.' });
    } catch (requestError: any) {
      showToast({ type: 'error', title: 'Could not update wishlist', message: requestError?.response?.data?.error?.message || 'Please try again.' });
    }
  };

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><LoadingSpinner size="lg" /></div>;

  return <main className="container-custom min-h-[60vh] py-10">
    <h1 className="heading-2">My Wishlist</h1>
    {error ? <div className="mt-8 rounded-xl border border-secondary-200 bg-white p-8 text-center"><p className="text-secondary-600">{error}</p><Link className="btn-primary mt-4 inline-flex" to="/login?redirect=%2Fwishlist">Sign in</Link></div>
      : items.length === 0 ? <div className="mt-8 rounded-xl border border-secondary-200 bg-white p-12 text-center"><Heart className="mx-auto h-12 w-12 text-secondary-300"/><h2 className="mt-4 text-lg font-semibold">Your wishlist is empty</h2><p className="mt-2 text-secondary-600">Save products you’d like to revisit.</p><Link className="btn-primary mt-5 inline-flex" to="/products">Browse products</Link></div>
      : <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map(item => <article key={item.id} className="overflow-hidden rounded-xl border border-secondary-200 bg-white">
        <Link to={`/products/${item.product.id}`} className="block aspect-[4/3] bg-secondary-100"><ProductImage src={item.product.images?.[0]?.url} alt={item.product.images?.[0]?.altText || item.product.name} className="h-full w-full object-cover"/></Link>
        <div className="flex items-center justify-between gap-4 p-4"><div><Link className="font-medium hover:text-primary-600" to={`/products/${item.product.id}`}>{item.product.name}</Link><p className="mt-1 text-secondary-600">{formatPrice(item.product.price)}</p></div><Button variant="outline" aria-label={`Remove ${item.product.name} from wishlist`} onClick={() => void removeItem(item.product.id)}><Trash2 className="h-4 w-4"/></Button></div>
      </article>)}</div>}
  </main>;
}

export default Wishlist;
