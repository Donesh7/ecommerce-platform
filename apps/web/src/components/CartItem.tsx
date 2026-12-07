// Cart Item Component

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { TrashIcon } from './Icons';
import { useToast } from './Toast';
import { Button } from './ui/Button';
import { useNavigate } from 'react-router-dom';

interface CartItemProps {
  item: any;
  onUpdateQuantity: (productId: string, quantity: number) => Promise<void>;
  onRemove: (productId: string) => Promise<void>;
}

export function CartItem({ item, onUpdateQuantity, onRemove }: CartItemProps) {
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();
  const navigate = useNavigate();
  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(price));
  };

  const updateQuantity = async (quantity: number) => {
    setBusy(true);
    try {
      await onUpdateQuantity(item.product.id, quantity);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Cart update failed', message: error.response?.data?.error?.message || error.message || 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async () => {
    setBusy(true);
    try {
      await onRemove(item.product.id);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not remove item', message: error.response?.data?.error?.message || error.message || 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="px-6 py-6 flex gap-4">
      <Link to={`/products/${item.product.id}`} className="relative w-24 h-24 flex-shrink-0 rounded-lg overflow-hidden bg-secondary-50">
        {item.product.images?.[0] && (
          <img
            src={item.product.images[0].url}
            alt={item.product.images[0].altText || item.product.name}
            className="w-full h-full object-cover"
          />
        )}
      </Link>

      <div className="flex-1 min-w-0">
        <Link to={`/products/${item.product.id}`} className="font-medium text-secondary-900 hover:text-primary-600 line-clamp-2 block mb-1">
          {item.product.name}
        </Link>
        <p className="text-sm text-secondary-500 mb-2">{formatPrice(item.unitPrice)}</p>

        <div className="flex items-center gap-3">
          <div className="flex items-center border border-secondary-300 rounded-lg overflow-hidden">
            <button
              onClick={() => void updateQuantity(item.quantity - 1)}
              disabled={busy || item.quantity <= 1}
              aria-label={`Decrease quantity of ${item.product.name}`}
              className="w-10 h-10 flex items-center justify-center hover:bg-secondary-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4 text-secondary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
              </svg>
            </button>
            <span className="w-10 text-center font-medium">{item.quantity}</span>
            <button
              onClick={() => void updateQuantity(item.quantity + 1)}
              disabled={busy}
              aria-label={`Increase quantity of ${item.product.name}`}
              className="w-10 h-10 flex items-center justify-center hover:bg-secondary-50 disabled:opacity-50"
            >
              <svg className="w-4 h-4 text-secondary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>

          <span className="font-semibold text-secondary-900 ml-auto">{formatPrice(Number(item.unitPrice) * item.quantity)}</span>
        </div>

        <button
          onClick={() => void removeItem()}
          disabled={busy}
          className="mt-3 text-sm text-red-500 hover:text-red-700 font-medium flex items-center gap-1 disabled:opacity-50"
        >
          <TrashIcon className="w-4 h-4" />
          Remove
        </button>
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          onClick={() => navigate(`/checkout?buyNow=${encodeURIComponent(item.product.id)}`)}
        >
          Buy Now
        </Button>
      </div>
    </div>
  );
}
