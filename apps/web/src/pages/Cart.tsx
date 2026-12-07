// Cart Page

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useToast } from '../components/Toast';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Modal } from '../components/ui/Modal';
import { CartItem } from '../components/CartItem';
import { EmptyCartIcon } from '../components/EmptyCartIcon';
import { useAuth } from '../context/AuthContext';

export function Cart() {
  const { cart, loading, loadError, fetchCart, itemCount, subtotal, updateQuantity, removeFromCart, clearCart, applyCoupon, removeCoupon } = useCart();
  const { showToast } = useToast();
  const { isAuthenticated } = useAuth();
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(price));
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;

    setApplyingCoupon(true);
    setCouponError(null);
    setCouponSuccess(null);

    try {
      const result = await applyCoupon(couponCode.trim());
      setCouponSuccess(`Coupon applied! You saved ${formatPrice(result.discountAmount)}`);
      setCouponCode('');
    } catch (err: any) {
      setCouponError(err.response?.data?.error?.message || 'Invalid coupon code');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      await removeCoupon();
      showToast({ type: 'success', title: 'Coupon removed' });
    } catch {
      showToast({ type: 'error', title: 'Failed to remove coupon' });
    }
  };

  const handleClearCart = async () => {
    try {
      await clearCart();
      showToast({ type: 'success', title: 'Cart cleared' });
      setShowClearConfirm(false);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not clear cart', message: error.response?.data?.error?.message || error.message || 'Please try again.' });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary-50">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const isEmpty = !cart?.items || cart.items.length === 0;

  const renderEmptyCart = () => (
    <div className="text-center py-16">
      <EmptyCartIcon />
      <h2 className="text-2xl font-bold text-secondary-900 mb-2">Your cart is empty</h2>
      <p className="text-secondary-500 mb-8 max-w-md mx-auto">
        Looks like you haven't added any products yet. Start shopping to fill your cart!
      </p>
      <Link to="/products" className="btn-primary btn-lg">
        Continue Shopping
      </Link>
    </div>
  );

  if (loadError) {
    return (
      <div className="min-h-screen bg-secondary-50">
        <div className="container-custom py-16 text-center">
          <h1 className="heading-2 mb-3">Your cart could not be loaded</h1>
          <p className="text-secondary-600 mb-6">{loadError}</p>
          <Button onClick={() => void fetchCart()}>Try Again</Button>
        </div>
      </div>
    );
  }

  const renderCartContent = () => (
    <div className="grid lg:grid-cols-3 gap-8">
      {/* Cart Items */}
      <div className="lg:col-span-2">
        <div className="bg-white rounded-2xl border border-secondary-200 overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-secondary-200">
            <h2 className="text-lg font-semibold text-secondary-900">Cart Items ({itemCount})</h2>
          </div>

          {/* Items */}
          <div className="divide-y divide-secondary-200">
            {cart?.items.map(item => (
              <CartItem
                key={item.id}
                item={item}
                onUpdateQuantity={updateQuantity}
                onRemove={removeFromCart}
              />
            ))}
          </div>
        </div>

        {/* Coupon Section */}
        <div className="mt-6 bg-white rounded-2xl border border-secondary-200 p-6">
          <h3 className="font-semibold text-secondary-900 mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
            </svg>
            Promo Code
          </h3>
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="Enter promo code"
              className="flex-1"
            />
            <Button
              onClick={handleApplyCoupon}
              disabled={applyingCoupon || !couponCode.trim()}
              className="whitespace-nowrap"
            >
              {applyingCoupon ? 'Applying...' : 'Apply'}
            </Button>
            {couponSuccess && (
              <div className="sm:col-start-2 flex items-center gap-2 text-green-600 text-sm">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {couponSuccess}
                <button onClick={handleRemoveCoupon} className="text-green-600 hover:underline ml-2">Remove</button>
              </div>
            )}
            {couponError && (
              <p className="text-red-500 text-sm sm:col-start-2">{couponError}</p>
            )}
          </div>
        </div>
      </div>

      {/* Order Summary */}
      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl border border-secondary-200 p-6 sticky top-24">
          <h2 className="heading-4 mb-6">Order Summary</h2>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-secondary-600">Subtotal</dt>
              <dd className="font-medium text-secondary-900">{formatPrice(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-secondary-600">Estimated Tax (8%)</dt>
              <dd className="font-medium text-secondary-900">{formatPrice(subtotal * 0.08)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-secondary-600">Shipping</dt>
              <dd className="font-medium text-secondary-900">
                {subtotal >= 100 ? (
                  <span className="text-green-600">FREE</span>
                ) : (
                  formatPrice(9.99)
                )}
              </dd>
            </div>
            {couponSuccess && (
              <div className="flex justify-between text-green-600">
                <dt>Discount</dt>
                <dd className="font-medium">-</dd>
              </div>
            )}
          </dl>

          <div className="border-t border-secondary-200 pt-4 mt-4">
            <div className="flex justify-between text-lg font-bold">
              <dt className="text-secondary-900">Total</dt>
              <dd className="text-secondary-900">{formatPrice(subtotal * 1.08 + (subtotal >= 100 ? 0 : 9.99))}</dd>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <Link to={isAuthenticated ? '/checkout' : '/login?redirect=%2Fcheckout'} className="btn-primary w-full justify-center btn-lg">
              {isAuthenticated ? 'Proceed to Checkout' : 'Sign in to Checkout'}
            </Link>
            {!isAuthenticated && <p className="text-center text-xs text-secondary-500">Sign in or create an account to place an order.</p>}
            <Link to="/products" className="btn-outline w-full justify-center">
              Continue Shopping
            </Link>
          </div>

          {/* Trust Badges */}
          <div className="mt-8 pt-6 border-t border-secondary-200 space-y-3">
            <div className="flex items-center gap-2 text-sm text-secondary-600">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 011-1h2a1 1 0 011 1v15a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h2" />
              </svg>
              <span>Free shipping over $100</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-secondary-600">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.049c-.07-.006-.152-.017-.23-.026A11.94 11.94 0 0012 2.944c-3.526 0-6.78 1.48-10 4.047" />
              </svg>
              <span>Secure checkout</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-secondary-600">
              <svg className="w-5 h-5 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>30-day returns</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderClearCartModal = () => (
    <Modal
      isOpen={showClearConfirm}
      onClose={() => setShowClearConfirm(false)}
      title="Clear Cart"
      size="sm"
    >
      <div>
        <p className="text-secondary-600 mb-6">Are you sure you want to remove all items from your cart? This action cannot be undone.</p>
        <div className="flex gap-3 justify-end">
          <Button variant="outline" onClick={() => setShowClearConfirm(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleClearCart}>Clear Cart</Button>
        </div>
      </div>
    </Modal>
  );

  return (
    <div className="min-h-screen bg-secondary-50">
      {/* Page Header */}
      <div className="bg-white border-b border-secondary-200">
        <div className="container-custom py-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="heading-2">Shopping Cart</h1>
              <p className="text-secondary-600 mt-1">{itemCount} {itemCount === 1 ? 'item' : 'items'} in your cart</p>
            </div>
            {!isEmpty && (
              <button
                onClick={() => setShowClearConfirm(true)}
                className="text-sm text-red-600 hover:text-red-700 font-medium flex items-center gap-1"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Clear Cart
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container-custom py-8 lg:py-12">
        {isEmpty ? renderEmptyCart() : renderCartContent()}
      </div>

      {renderClearCartModal()}
    </div>
  );
}

export default Cart;
