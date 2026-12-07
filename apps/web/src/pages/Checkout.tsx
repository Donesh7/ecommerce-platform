// Checkout Page

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Truck, Shield, RotateCcw, Check, ChevronLeft, ChevronRight, MapPin, CreditCard as CreditCardIcon, LockKeyhole, ShieldCheck, WalletCards, CircleCheck, PartyPopper } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { apiClient } from '../services/api';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Modal } from '../components/ui/Modal';
import { LOCATION_COUNTRIES, LOCATION_DATA } from '../data/locations';

const PAYMENT_METHODS = [
  { id: 'razorpay', label: 'Razorpay', icon: CreditCardIcon, description: 'Razorpay payment interface' },
];

const STEPS = [
  { id: 'shipping', label: 'Shipping', icon: Truck },
  { id: 'payment', label: 'Payment', icon: CreditCardIcon },
  { id: 'review', label: 'Review', icon: Check },
];

const CHECKOUT_IDEMPOTENCY_STORAGE_KEY = 'checkout.order.idempotency';

function getCheckoutIdempotencyKey(userId: string, orderData: Record<string, unknown>): string {
  const fingerprint = JSON.stringify({ userId, orderData });
  try {
    const saved = window.sessionStorage.getItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as { fingerprint?: string; key?: string; expiresAt?: number };
      if (parsed.fingerprint === fingerprint && parsed.key && parsed.expiresAt && parsed.expiresAt > Date.now()) {
        return parsed.key;
      }
    }
    const key = window.crypto.randomUUID();
    window.sessionStorage.setItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY, JSON.stringify({
      fingerprint,
      key,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    }));
    return key;
  } catch {
    return window.crypto.randomUUID();
  }
}

function clearCheckoutIdempotencyKey(): void {
  try {
    window.sessionStorage.removeItem(CHECKOUT_IDEMPOTENCY_STORAGE_KEY);
  } catch {
    // Storage can be disabled by browser privacy settings.
  }
}

export function Checkout() {
  const navigate = useNavigate();
  const { cart, loading: cartLoading, getSummary, applyCoupon, removeCoupon, fetchCart } = useCart();
  const [searchParams] = useSearchParams();
  const buyNowProductId = searchParams.get('buyNow');
  const buyNowQuantity = Math.max(1, Number(searchParams.get('quantity')) || 1);
  const [buyNowProduct, setBuyNowProduct] = useState<any>(null);
  const checkoutItems = buyNowProductId
    ? (buyNowProduct ? [{ id: buyNowProduct.id, productId: buyNowProduct.id, quantity: buyNowQuantity, unitPrice: buyNowProduct.price, product: buyNowProduct }] : [])
    : (cart?.items || []);
  const checkoutItemCount = checkoutItems.reduce((count, item) => count + item.quantity, 0);
  const checkoutSubtotal = checkoutItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, 0);
  const { user } = useAuth();
  const { showToast } = useToast();

  const [currentStep, setCurrentStep] = useState(0);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [shippingAddress, setShippingAddress] = useState<any>(null);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [billingAddress, setBillingAddress] = useState<any>(null);
  const sameAsBilling = true;
  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [completedOrder, setCompletedOrder] = useState<{ id: string; productNames: string[] } | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState<'shipping' | 'billing' | null>(null);
  const [addressForm, setAddressForm] = useState({
    type: 'SHIPPING' as 'SHIPPING' | 'BILLING',
    firstName: '',
    lastName: '',
    company: '',
    street: '',
    street2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'USA',
    phone: '',
    isDefault: false,
  });
  const availableStates = Object.keys(LOCATION_DATA[addressForm.country] || {});
  const availableCities = LOCATION_DATA[addressForm.country]?.[addressForm.state] || [];

  const updateAddressField = (field: keyof typeof addressForm, value: string | boolean) => {
    setAddressForm(current => {
      if (field === 'country') return { ...current, country: String(value), state: '', city: '' };
      if (field === 'state') return { ...current, state: String(value), city: '' };
      return { ...current, [field]: value };
    });
  };

  const [summary, setSummary] = useState({
    subtotal: 0,
    tax: 0,
    shipping: 0,
    discount: 0,
    total: 0,
  });

  useEffect(() => {
    if (!buyNowProductId) { setBuyNowProduct(null); return; }
    let active = true;
    apiClient.products.get(buyNowProductId).then((response) => {
      if (active) setBuyNowProduct(response.data?.data?.product || null);
    }).catch((error: unknown) => {
      console.error('Failed to load Buy Now product', error);
      if (active) setBuyNowProduct(null);
    });
    return () => { active = false; };
  }, [buyNowProductId]);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await getSummary();
      setSummary(res);
    } catch (err) {
      console.error('Failed to fetch summary', err);
    }
  }, [getSummary]);

  useEffect(() => {
    let active = true;
    apiClient.addresses.list().then((res) => {
      if (!active) return;
      const addresses = res.data?.data?.addresses || [];
      const savedShipping = addresses.find((address: any) => address.type === 'SHIPPING' && address.isDefault)
        || addresses.find((address: any) => address.type === 'SHIPPING');
      if (savedShipping) setShippingAddress(savedShipping);
      if (user) {
        setAddressForm((form) => ({
          ...form,
          firstName: savedShipping?.firstName || user.firstName || form.firstName,
          lastName: savedShipping?.lastName || user.lastName || form.lastName,
          phone: savedShipping?.phone || user.phone || form.phone,
          ...(savedShipping ? {
            street: savedShipping.street,
            street2: savedShipping.street2 || '',
            city: savedShipping.city,
            state: savedShipping.state,
            postalCode: savedShipping.postalCode,
            country: savedShipping.country,
          } : {}),
        }));
      }
    }).catch((error: unknown) => {
      console.error('Failed to load saved addresses', error);
    }).finally(() => {
      if (active) setAddressesLoading(false);
    });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (buyNowProductId) {
      const shippingAmount = checkoutSubtotal >= 100 ? 0 : 9.99;
      const taxAmount = Math.round(checkoutSubtotal * 0.08 * 100) / 100;
      setSummary({ subtotal: checkoutSubtotal, tax: taxAmount, shipping: shippingAmount, discount: 0, total: checkoutSubtotal + taxAmount + shippingAmount });
      setCouponCode('');
      setCouponSuccess(null);
      setCouponError(null);
      return;
    }
    fetchSummary();
  }, [buyNowProductId, checkoutSubtotal, fetchSummary]);

  const formatPrice = (price: number | string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(price));
  };

  const handleNextStep = () => {
    if (currentStep === 0 && (addressesLoading || !shippingAddress)) {
      if (addressesLoading) return;
      showToast({ type: 'error', title: 'Shipping address required', message: 'Please select or add a shipping address' });
      return;
    }
    if (currentStep === 1 && !paymentMethod) {
      showToast({ type: 'error', title: 'Payment method required', message: 'Please select a payment method' });
      return;
    }
    setCurrentStep(prev => Math.min(prev + 1, STEPS.length - 1));
  };

  const handlePrevStep = () => {
    setCurrentStep(prev => Math.max(prev - 1, 0));
  };

  const handlePlaceOrder = async () => {
    if (!shippingAddress) {
      showToast({ type: 'error', title: 'Missing address', message: 'Please add a shipping address' });
      return;
    }

    setProcessingPayment(true);
    try {
      const orderData = {
        shippingAddressId: shippingAddress.id,
        billingAddressId: sameAsBilling ? shippingAddress.id : billingAddress?.id,
        couponCode: buyNowProductId ? undefined : couponCode || undefined,
        productId: buyNowProductId || undefined,
        quantity: buyNowProductId ? buyNowQuantity : undefined,
      };

      const idempotencyKey = getCheckoutIdempotencyKey(user?.id || 'anonymous', orderData);
      const response = await apiClient.orders.create(orderData, idempotencyKey);

      if (response.data.success) {
        const order = response.data.data.order;

        const paymentResponse = await apiClient.payments.create({
          orderId: order.id,
          provider: 'MOCK',
        });
        await apiClient.payments.mockSuccess(order.id, paymentResponse.data.data.payment.id);
        await fetchCart();
        clearCheckoutIdempotencyKey();
        setCompletedOrder({
          id: order.id,
          productNames: checkoutItems.map((item) => item.product.name),
        });
      }
    } catch (err: any) {
      const apiError = err.response?.data?.error;
      const fieldErrors = Array.isArray(apiError?.details?.fields)
        ? apiError.details.fields.map((field: { field?: string; message?: string }) =>
            `${field.field ? `${field.field}: ` : ''}${field.message || ''}`.trim()
          ).filter(Boolean).join(' ')
        : '';
      const cartErrors = Array.isArray(apiError?.details?.errors)
        ? apiError.details.errors.join(' ')
        : '';
      showToast({
        type: 'error',
        title: 'Order failed',
        message: fieldErrors || cartErrors || apiError?.message || err.message || 'Please try again.',
      });
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleOpenAddressModal = (type: 'shipping' | 'billing', address?: any) => {
    if (address) {
      setAddressForm({
        type: address.type,
        firstName: address.firstName,
        lastName: address.lastName,
        company: address.company || '',
        street: address.street,
        street2: address.street2 || '',
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country,
        phone: address.phone || '',
        isDefault: address.isDefault || false,
      });
    } else {
      setAddressForm({
        type: type === 'shipping' ? 'SHIPPING' : 'BILLING',
        firstName: '',
        lastName: '',
        company: '',
        street: '',
        street2: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'USA',
        phone: '',
        isDefault: false,
      });
    }
    setEditingAddress(type);
    setAddressModalOpen(true);
  };

  const handleSaveAddress = async () => {
    if (savingAddress) return;

    const payload = {
      ...addressForm,
      company: addressForm.company.trim() || undefined,
      street2: addressForm.street2.trim() || undefined,
      phone: addressForm.phone.trim() || undefined,
      firstName: addressForm.firstName.trim(),
      lastName: addressForm.lastName.trim(),
      street: addressForm.street.trim(),
      city: addressForm.city.trim(),
      state: addressForm.state.trim(),
      postalCode: addressForm.postalCode.trim(),
      country: addressForm.country.trim(),
    };

    if (!payload.firstName || !payload.lastName || !payload.street || !payload.city ||
        !payload.state || !payload.postalCode || !payload.country) {
      showToast({ type: 'error', title: 'Check the address', message: 'Complete all required address fields.' });
      return;
    }

    setSavingAddress(true);
    try {
      if (editingAddress === 'shipping') {
        if (shippingAddress?.id) {
          const res = await apiClient.addresses.update(shippingAddress.id, payload);
          setShippingAddress(res.data.data.address);
        } else {
          const res = await apiClient.addresses.create(payload);
          setShippingAddress(res.data.data.address);
        }
      } else if (editingAddress === 'billing') {
        if (billingAddress?.id) {
          const res = await apiClient.addresses.update(billingAddress.id, payload);
          setBillingAddress(res.data.data.address);
        } else {
          const res = await apiClient.addresses.create(payload);
          setBillingAddress(res.data.data.address);
        }
      }
      showToast({ type: 'success', title: 'Address saved' });
      setAddressModalOpen(false);
      setEditingAddress(null);
      fetchSummary();
    } catch (err: any) {
      const apiError = err.response?.data?.error;
      const fieldErrors = Array.isArray(apiError?.details?.fields)
        ? apiError.details.fields.map((field: { field?: string; message?: string }) =>
            `${field.field ? `${field.field}: ` : ''}${field.message || ''}`.trim()
          ).filter(Boolean).join(' ')
        : '';
      showToast({
        type: 'error',
        title: 'Failed to save',
        message: fieldErrors || apiError?.message || err.message || 'Please check your connection and try again.',
      });
    } finally {
      setSavingAddress(false);
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setApplyingCoupon(true);
    try {
      await applyCoupon(couponCode.trim());
      setCouponSuccess('Coupon applied!');
      setCouponCode('');
      fetchSummary();
    } catch (err: any) {
      setCouponError(err.response?.data?.error?.message || 'Invalid coupon');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      await removeCoupon();
      setCouponSuccess('Coupon removed');
      fetchSummary();
    } catch {
      showToast({ type: 'error', title: 'Failed to remove coupon' });
    }
  };

  if (cartLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-secondary-50"><LoadingSpinner size="lg" /></div>;
  }

  if (completedOrder) {
    return (
      <main className="min-h-screen overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-green-100 px-4 py-16">
        <div className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center text-center">
          <div className="relative mb-8 flex h-36 w-36 items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-emerald-200/70 animate-ping" />
            <span className="absolute inset-3 rounded-full bg-emerald-100 animate-pulse" />
            <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-300/60 animate-[scaleIn_0.5s_ease-out]">
              <Check className="h-12 w-12 animate-[scaleIn_0.35s_ease-out_0.2s_both]" strokeWidth={3} />
            </div>
            <PartyPopper className="absolute -right-5 top-2 h-8 w-8 text-amber-500 animate-bounce" />
            <span className="absolute -left-3 bottom-3 h-3 w-3 rounded-full bg-amber-400 animate-ping" />
          </div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-1.5 text-sm font-semibold text-emerald-800"><CircleCheck className="h-4 w-4" /> Payment successful</p>
          <h1 className="text-3xl font-bold tracking-tight text-secondary-900 sm:text-4xl">Thank you for your order!</h1>
          <p className="mt-3 text-secondary-600">Payment confirmed for <span className="font-semibold text-secondary-900">{completedOrder.productNames.join(', ')}</span>.</p>
          <Button className="mt-8" size="lg" onClick={() => navigate(`/account/orders/${completedOrder.id}`)}>View your order</Button>
          <Link className="mt-4 text-sm font-medium text-primary-700 hover:underline" to="/products">Continue shopping</Link>
        </div>
      </main>
    );
  }

  if (checkoutItems.length === 0 && (!buyNowProductId || !buyNowProduct)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-secondary-50">
        <div className="text-center px-4">
          <Truck className="w-16 h-16 text-secondary-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-secondary-900 mb-2">Cart is Empty</h2>
          <p className="text-secondary-500 mb-6">{buyNowProductId ? 'This product is unavailable. Please return to the product page.' : 'Add items to your cart before checking out'}</p>
          <Link to="/products" className="btn-primary">Continue Shopping</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary-50">
      {/* Progress Steps */}
      <div className="bg-white border-b border-secondary-200 sticky top-0 z-10">
        <div className="container-custom">
          <div className="flex items-center justify-between py-4">
            <div className="flex items-center gap-4">
              {STEPS.map((step, index) => (
                <div key={step.id} className="flex items-center">
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                      index < currentStep ? 'bg-primary-600 text-white' :
                      index === currentStep ? 'bg-primary-100 text-primary-700' :
                      'bg-secondary-200 text-secondary-500'
                    }`}>
                      {index < currentStep ? <Check className="w-5 h-5" /> : <step.icon className="w-5 h-5" />}
                    </div>
                    {index < STEPS.length - 1 && (
                      <div className={`w-16 h-0.5 hidden sm:block ${index < currentStep ? 'bg-primary-600' : 'bg-secondary-200'}`} />
                    )}
                  </div>
                  <span className={`text-sm font-medium hidden sm:block ${index === currentStep ? 'text-primary-700' : 'text-secondary-500'}`}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="container-custom py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Form Section */}
          <div className="lg:col-span-2 space-y-6">
            {/* Step 1: Shipping Address */}
            {currentStep === 0 && (
              <div className="space-y-6">
                <h2 className="heading-3">Shipping Address</h2>

                {addressesLoading ? (
                  <div className="flex items-center justify-center rounded-xl border border-secondary-200 bg-white p-10"><LoadingSpinner /></div>
                ) : shippingAddress ? (
                  <div className="bg-white border border-secondary-200 rounded-xl p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <MapPin className="w-6 h-6 text-primary-600" />
                        <div>
                          <p className="font-medium text-secondary-900">{shippingAddress.firstName} {shippingAddress.lastName}</p>
                          <p className="text-sm text-secondary-600">{shippingAddress.street}{shippingAddress.street2 ? ', ' + shippingAddress.street2 : ''}</p>
                          <p className="text-sm text-secondary-600">{shippingAddress.city}, {shippingAddress.state} {shippingAddress.postalCode}</p>
                          <p className="text-sm text-secondary-600">{shippingAddress.country}</p>
                          {shippingAddress.phone && <p className="text-sm text-secondary-600">{shippingAddress.phone}</p>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleOpenAddressModal('shipping', shippingAddress)}>Edit</Button>
                        <Button variant="ghost" size="sm" onClick={() => setShippingAddress(null)}>Change</Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white border border-secondary-200 rounded-xl p-6">
                    <p className="text-secondary-600 mb-4">No shipping address saved. Please add one to continue.</p>
                    <Button onClick={() => handleOpenAddressModal('shipping')} className="w-full">
                      <MapPin className="w-5 h-5 mr-2" />
                      Add Shipping Address
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Payment Method */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div>
                  <p className="mb-1 flex items-center gap-2 text-sm font-medium text-primary-700"><LockKeyhole className="h-4 w-4" /> Secure checkout</p>
                  <h2 className="heading-3">Choose how to pay</h2>
                  <p className="mt-2 text-sm text-secondary-600">Review your payment selection before placing your order.</p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-secondary-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-slate-950 via-slate-900 to-primary-950 px-6 py-5 text-white">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15"><WalletCards className="h-6 w-6" /></div>
                      <div><p className="text-xs font-medium uppercase tracking-[0.16em] text-white/60">ShopHub checkout</p><p className="mt-0.5 font-semibold">Payment portal</p></div>
                    </div>
                    <div className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-medium text-emerald-200">Encrypted session</div>
                  </div>

                  <div className="grid gap-0 md:grid-cols-[1fr_0.85fr]">
                    <div className="p-6 sm:p-7">
                      <p className="text-sm font-medium text-secondary-500">Amount due</p>
                      <p className="mt-1 text-3xl font-bold tracking-tight text-secondary-900">{formatPrice(summary.total || total(checkoutSubtotal))}</p>
                      <div className="my-6 border-t border-secondary-100" />
                      <p className="mb-3 text-sm font-semibold text-secondary-900">Available payment method</p>
                      <div className="rounded-xl border border-primary-500 bg-primary-50/70 p-4 ring-2 ring-primary-100">
                        {PAYMENT_METHODS.map(method => (
                          <label key={method.id} className="flex cursor-pointer items-start gap-3">
                            <input type="radio" name="payment" value={method.id} checked={paymentMethod === method.id} onChange={() => setPaymentMethod(method.id)} className="mt-1 h-4 w-4 accent-primary-600" />
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-primary-700 shadow-sm"><method.icon className="h-5 w-5" /></span>
                            <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 font-semibold text-secondary-900">{method.label}<span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700">Selected</span></span><span className="mt-1 block text-sm leading-5 text-secondary-600">{method.description}</span></span>
                            {paymentMethod === method.id && <CircleCheck className="h-5 w-5 shrink-0 text-primary-600" />}
                          </label>
                        ))}
                      </div>
                      <div className="mt-5 flex items-start gap-2 rounded-lg bg-secondary-50 p-3 text-xs leading-5 text-secondary-600"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><p>Razorpay payment interface selected. No card or bank details are collected on this screen.</p></div>
                    </div>

                    <aside className="border-t border-secondary-100 bg-secondary-50/70 p-6 md:border-l md:border-t-0 sm:p-7">
                      <h3 className="font-semibold text-secondary-900">Order overview</h3>
                      <div className="mt-4 space-y-3 text-sm">
                        <div className="flex justify-between gap-3"><span className="text-secondary-600">Items ({checkoutItemCount})</span><span className="font-medium text-secondary-900">{formatPrice(summary.subtotal || checkoutSubtotal)}</span></div>
                        <div className="flex justify-between gap-3"><span className="text-secondary-600">Estimated tax</span><span className="font-medium text-secondary-900">{formatPrice(summary.tax || checkoutSubtotal * 0.08)}</span></div>
                        <div className="flex justify-between gap-3"><span className="text-secondary-600">Shipping</span><span className="font-medium text-secondary-900">{(summary.shipping || (checkoutSubtotal >= 100 ? 0 : 9.99)) === 0 ? 'Free' : formatPrice(summary.shipping || 9.99)}</span></div>
                      </div>
                      <div className="my-5 border-t border-secondary-200" />
                      <div className="flex items-end justify-between gap-3"><span className="font-semibold text-secondary-900">Total</span><span className="text-xl font-bold text-secondary-900">{formatPrice(summary.total || total(checkoutSubtotal))}</span></div>
                      <p className="mt-5 flex items-center gap-2 text-xs text-secondary-500"><LockKeyhole className="h-4 w-4 text-emerald-600" /> Your checkout session is secure.</p>
                    </aside>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-secondary-500">
                  <span className="flex items-center gap-1.5"><Shield className="h-4 w-4 text-emerald-600" /> Secure checkout</span>
                  <span className="flex items-center gap-1.5"><RotateCcw className="h-4 w-4 text-emerald-600" /> 30-day returns</span>
                  <span className="flex items-center gap-1.5"><Check className="h-4 w-4 text-emerald-600" /> Payment confirmation shown after order placement</span>
                </div>
              </div>
            )}

            {/* Step 3: Review Order */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <h2 className="heading-3">Review Order</h2>

                {/* Items */}
                <div className="bg-white border border-secondary-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-secondary-200">
                    <h3 className="font-semibold text-secondary-900">Order Items ({checkoutItemCount})</h3>
                  </div>
                  <div className="divide-y divide-secondary-200 max-h-64 overflow-y-auto">
                    {checkoutItems.map(item => (
                      <div key={item.id} className="px-6 py-4 flex gap-4">
                        <Link to={`/products/${item.product.id}`} className="relative w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden bg-secondary-50">
                          {item.product.images[0] && (
                            <img src={item.product.images[0].url} alt={item.product.name} className="w-full h-full object-cover" />
                          )}
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link to={`/products/${item.product.id}`} className="font-medium text-sm text-secondary-900 hover:text-primary-600">{item.product.name}</Link>
                          <p className="text-sm text-secondary-500">${Number(item.unitPrice).toFixed(2)} x {item.quantity}</p>
                        </div>
                        <span className="font-semibold text-secondary-900">${(Number(item.unitPrice) * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Addresses Summary */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-white border border-secondary-200 rounded-xl p-4">
                    <h4 className="font-medium text-secondary-900 mb-2 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-primary-600" />
                      Shipping To
                    </h4>
                    {shippingAddress && (
                      <address className="text-sm text-secondary-600 not-italic">
                        <p>{shippingAddress.firstName} {shippingAddress.lastName}</p>
                        <p>{shippingAddress.street}{shippingAddress.street2 ? ', ' + shippingAddress.street2 : ''}</p>
                        <p>{shippingAddress.city}, {shippingAddress.state} {shippingAddress.postalCode}</p>
                        <p>{shippingAddress.country}</p>
                      </address>
                    )}
                  </div>
                  <div className="bg-white border border-secondary-200 rounded-xl p-4">
                    <h4 className="font-medium text-secondary-900 mb-2 flex items-center gap-2">
                      <CreditCardIcon className="w-4 h-4 text-primary-600" />
                      Payment Method
                    </h4>
                    <p className="text-secondary-600">
                      {PAYMENT_METHODS.find(m => m.id === paymentMethod)?.label}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex justify-between pt-4 border-t border-secondary-200">
              {currentStep > 0 && (
                <Button variant="outline" onClick={handlePrevStep}>
                  <ChevronLeft className="w-4 h-4 mr-2" />
                  Back
                </Button>
              )}
              {currentStep < STEPS.length - 1 ? (
                <Button onClick={handleNextStep} className="ml-auto" size="lg">
                  Continue
                  <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              ) : (
                <Button onClick={handlePlaceOrder} disabled={processingPayment} className="ml-auto" size="lg">
                  {processingPayment ? 'Processing...' : 'Place Order'}
                </Button>
              )}
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white border border-secondary-200 rounded-2xl p-6 sticky top-24">
              <h2 className="heading-4 mb-6">Order Summary</h2>

              <dl className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-secondary-600">Subtotal ({checkoutItemCount} items)</dt>
                  <dd className="font-medium text-secondary-900">{formatPrice(summary.subtotal || checkoutSubtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-secondary-600">Estimated Tax (8%)</dt>
                  <dd className="font-medium text-secondary-900">{formatPrice(summary.tax || checkoutSubtotal * 0.08)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-secondary-600">Shipping</dt>
                  <dd className="font-medium text-secondary-900">
                    {(summary.shipping || (checkoutSubtotal >= 100 ? 0 : 9.99)) === 0 ? (
                      <span className="text-green-600">FREE</span>
                    ) : (
                      formatPrice(summary.shipping || (checkoutSubtotal >= 100 ? 0 : 9.99))
                    )}
                  </dd>
                </div>
                {couponSuccess && (
                  <div className="flex justify-between text-green-600">
                    <dt>Discount</dt>
                    <dd className="font-medium">-{formatPrice(Math.abs((summary.subtotal || checkoutSubtotal) + (summary.tax || (checkoutSubtotal * 0.08)) + (summary.shipping || (checkoutSubtotal >= 100 ? 0 : 9.99)) - (summary.total || total(checkoutSubtotal))))}</dd>
                  </div>
                )}
              </dl>

              <div className="border-t border-secondary-200 pt-4 mt-4">
                <div className="flex justify-between text-lg font-bold">
                  <dt className="text-secondary-900">Total</dt>
                  <dd className="text-secondary-900">{formatPrice(summary.total || total(checkoutSubtotal))}</dd>
                </div>
              </div>

              {/* Coupon */}
              {!buyNowProductId && <div className="mt-6 pt-6 border-t border-secondary-200">
                <h4 className="font-medium text-secondary-900 mb-3">Promo Code</h4>
                <div className="flex gap-2">
                  <Input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Enter code"
                    className="flex-1"
                  />
                  <Button onClick={handleApplyCoupon} disabled={applyingCoupon || !couponCode.trim()} size="sm">
                    {applyingCoupon ? 'Applying…' : 'Apply'}
                  </Button>
                </div>
                {couponError && <p className="text-red-500 text-sm mt-2">{couponError}</p>}
                {couponSuccess && (
                  <div className="text-green-600 text-sm mt-2 flex items-center justify-between">
                    <span>{couponSuccess}</span>
                    <button onClick={handleRemoveCoupon} className="text-green-600 hover:underline text-sm">Remove</button>
                  </div>
                )}
              </div>}

              {/* Trust Badges */}
              <div className="mt-8 pt-6 border-t border-secondary-200 space-y-3">
                <div className="flex items-center gap-2 text-sm text-secondary-600">
                  <Shield className="w-5 h-5 text-primary-600" />
                  <span>Secure checkout</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600">
                  <RotateCcw className="w-5 h-5 text-primary-600" />
                  <span>30-day returns</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600">
                  <Truck className="w-5 h-5 text-primary-600" />
                  <span>Free shipping over $100</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Address Modal */}
      <Modal
        isOpen={addressModalOpen}
        onClose={() => { setAddressModalOpen(false); setEditingAddress(null); }}
        title={editingAddress ? `Edit ${editingAddress} Address` : 'Add New Address'}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="First Name" value={addressForm.firstName} onChange={(e) => setAddressForm(f => ({ ...f, firstName: e.target.value }))} required />
            <Input label="Last Name" value={addressForm.lastName} onChange={(e) => setAddressForm(f => ({ ...f, lastName: e.target.value }))} required />
          </div>
          <Input label="Company (Optional)" value={addressForm.company} onChange={(e) => setAddressForm(f => ({ ...f, company: e.target.value }))} />
          <Input label="Street Address" value={addressForm.street} onChange={(e) => setAddressForm(f => ({ ...f, street: e.target.value }))} required />
          <Input label="Apartment/Suite (Optional)" value={addressForm.street2} onChange={(e) => setAddressForm(f => ({ ...f, street2: e.target.value }))} />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="address-state" className="label">State <span className="text-red-500 ml-1">*</span></label>
              {availableStates.length ? (
                <select id="address-state" className="input w-full" value={addressForm.state} onChange={e => updateAddressField('state', e.target.value)} required>
                  <option value="">Select state / province</option>
                  {availableStates.map(state => <option key={state} value={state}>{state}</option>)}
                </select>
              ) : (
                <Input id="address-state" value={addressForm.state} onChange={e => updateAddressField('state', e.target.value)} placeholder="Enter state or province" required />
              )}
            </div>
            <div>
              <label htmlFor="address-city" className="label">City <span className="text-red-500 ml-1">*</span></label>
              {availableCities.length ? (
                <select id="address-city" className="input w-full" value={addressForm.city} onChange={e => updateAddressField('city', e.target.value)} required>
                  <option value="">Select city</option>
                  {availableCities.map(city => <option key={city} value={city}>{city}</option>)}
                </select>
              ) : (
                <Input id="address-city" value={addressForm.city} onChange={e => updateAddressField('city', e.target.value)} placeholder="Enter city" required />
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Postal Code" value={addressForm.postalCode} onChange={(e) => setAddressForm(f => ({ ...f, postalCode: e.target.value }))} required />
            <div>
              <label htmlFor="address-country" className="label">Country <span className="text-red-500 ml-1">*</span></label>
              <select id="address-country" className="input w-full" value={addressForm.country} onChange={e => updateAddressField('country', e.target.value)} required>
                <option value="">Select country</option>
                {LOCATION_COUNTRIES.map(country => <option key={country} value={country}>{country}</option>)}
              </select>
            </div>
          </div>
          <Input label="Phone" type="tel" value={addressForm.phone} onChange={(e) => setAddressForm(f => ({ ...f, phone: e.target.value }))} />
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={addressForm.isDefault} onChange={(e) => setAddressForm(f => ({ ...f, isDefault: e.target.checked }))} className="w-4 h-4 text-primary-600 border-secondary-300 rounded focus:ring-primary-500" />
            <span className="text-sm text-secondary-700">Set as default address</span>
          </label>
          <div className="flex gap-3 pt-4 border-t border-secondary-200">
            <Button variant="outline" className="flex-1" onClick={() => { setAddressModalOpen(false); setEditingAddress(null); }}>Cancel</Button>
            <Button variant="primary" className="flex-1" onClick={handleSaveAddress} loading={savingAddress}>Save Address</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

const tax = (subtotal: number) => subtotal * 0.08;
const shipping = (subtotal: number) => subtotal >= 100 ? 0 : 9.99;
const total = (subtotal: number) => subtotal + tax(subtotal) + shipping(subtotal);
