// Header Component

import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, Search, ShoppingCart, User, ChevronDown, Heart, Box, MapPin, Settings, LogOut, Package, LayoutDashboard, CircleUserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Modal } from './ui/Modal';
import { apiClient } from '../services/api';

export function Header() {
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount, cart, updateQuantity, removeFromCart } = useCart();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string; icon: string }>>([]);
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<Array<{ id: string; slug: string; name: string; price: number | string; images?: Array<{ url: string }> }>>([]);
  const [searching, setSearching] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiClient.categories.list({ isActive: true, limit: 50 })
      .then(response => { if (response.data.success) setCategories(response.data.data.data.map((category: any) => ({ ...category, icon: category.icon || '🛍️' }))); })
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    const query = searchText.trim();
    if (query.length < 2) { setSuggestions([]); setSearching(false); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await apiClient.products.list({ search: query, limit: 6, status: 'ACTIVE' });
        if (active && response.data.success) setSuggestions(response.data.data.data);
      } catch {
        if (active) setSuggestions([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [searchText]);

  const submitSearch = (event?: React.FormEvent) => {
    event?.preventDefault();
    const query = searchText.trim();
    if (!query) return;
    navigate(`/products?q=${encodeURIComponent(query)}`);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setSearchFocused(false);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-secondary-200">
      {/* Top Bar */}
      <div className="hidden lg:block bg-secondary-50 border-b border-secondary-200 py-2">
        <div className="container-custom flex items-center justify-between">
          <div className="flex items-center gap-4 text-sm text-secondary-600">
            <span className="flex items-center gap-1">
              <span className="text-primary-600">🚚</span>
              Free shipping on orders over $100
            </span>
            <span className="flex items-center gap-1">
              <span className="text-primary-600">🔄</span>
              30-day easy returns
            </span>
            <span className="flex items-center gap-1">
              <span className="text-primary-600">🔒</span>
              Secure checkout
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm text-secondary-600">
            <Link to="/account" className="hover:text-primary-600">My Account</Link>
            <span className="text-secondary-300">|</span>
            <Link to="/wishlist" className="hover:text-primary-600 flex items-center gap-1">
              <Heart className="w-4 h-4" />
              Wishlist
            </Link>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <div className="bg-white">
        <div className="container-custom">
          <div className="flex items-center justify-between h-16 lg:h-20">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="Go to homepage">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a2 2 0 00-2-2H6a2 2 0 00-2 2v18a2 2 0 002 2h12a2 2 0 002-2v-5" />
                </svg>
              </div>
              <span className="text-xl font-bold text-secondary-900 hidden sm:block">ShopHub</span>
            </Link>

            {/* Search Bar */}
            <div className="hidden lg:block flex-1 max-w-2xl mx-8">
              <form className="relative" onSubmit={submitSearch}>
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary-400" />
                <Input
                  type="search"
                  placeholder="Search products, brands, categories..."
                  className="pl-12 pr-4 py-2.5 bg-secondary-50 border-secondary-200 focus:bg-white focus:border-primary-500"
                  aria-label="Search products"
                  value={searchText}
                  onChange={event => setSearchText(event.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
                  onKeyDown={event => { if (event.key === 'Escape') setSearchFocused(false); }}
                />
                {searchFocused && searchText.trim().length >= 2 && <SearchSuggestions suggestions={suggestions} searching={searching} onSelect={() => { setSearchFocused(false); setSearchOpen(false); }} />}
              </form>
            </div>

            {/* Mobile Search Button */}
            <button
              className="lg:hidden p-2 text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100 rounded-lg"
              onClick={() => setSearchOpen(true)}
              aria-label="Open search"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* Right Side Actions */}
            <div className="flex items-center gap-2 lg:gap-4">
              {/* Categories Dropdown */}
              <div className="group relative hidden lg:block">
                <Button variant="ghost" size="md" className="gap-2 px-3 py-2">
                  <Box className="w-5 h-5" />
                  <span className="text-sm font-medium text-secondary-700">Categories</span>
                  <ChevronDown className="w-4 h-4" />
                </Button>
                <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-xl border border-secondary-200 shadow-lg py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                  {categories.map(cat => (
                    <Link
                      key={cat.slug}
                      to={`/products?category=${cat.slug}`}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm text-secondary-700 hover:bg-secondary-50 hover:text-primary-600 transition-colors"
                    >
                      <span className="text-lg">{cat.icon}</span>
                      {cat.name}
                    </Link>
                  ))}
                </div>
              </div>

              {/* Wishlist */}
              <Link
                to="/wishlist"
                className="relative p-2 text-secondary-600 hover:text-primary-600 hover:bg-secondary-50 rounded-lg transition-colors"
                aria-label="Wishlist"
              >
                <Heart className="w-5 h-5" />
              </Link>

              {/* Cart */}
              <button
                className="relative p-2 text-secondary-600 hover:text-primary-600 hover:bg-secondary-50 rounded-lg transition-colors"
                onClick={() => setCartDrawerOpen(true)}
                aria-label={`Shopping cart${itemCount > 0 ? ` with ${itemCount} items` : ' is empty'}`}
              >
                <ShoppingCart className="w-5 h-5" />
                {itemCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    {itemCount > 99 ? '99+' : itemCount}
                  </span>
                )}
              </button>

              {/* User Menu / Auth Buttons */}
              {isAuthenticated ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border transition-all ${userMenuOpen ? 'border-primary-200 bg-primary-50 shadow-sm' : 'border-transparent hover:border-secondary-200 hover:bg-secondary-50'}`}
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    aria-expanded={userMenuOpen}
                    aria-haspopup="true"
                    aria-label="Open account menu"
                  >
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-100 to-emerald-100 ring-1 ring-primary-100 flex items-center justify-center">
                      <span className="text-sm font-semibold text-primary-700">
                        {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase()}
                      </span>
                    </div>
                    <span className="hidden sm:block text-sm font-semibold text-secondary-800">
                      {user?.firstName || 'Account'}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-secondary-500 transition-transform duration-200 ${userMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {userMenuOpen && (
                    <div className="absolute right-0 top-full mt-3 w-72 overflow-hidden rounded-2xl border border-secondary-200 bg-white shadow-xl ring-1 ring-black/5 z-50 animate-fade-in">
                      <div className="bg-gradient-to-br from-primary-50 via-white to-emerald-50 px-4 py-4 border-b border-secondary-100">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-primary-100 flex items-center justify-center text-primary-700">
                            <CircleUserRound className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-secondary-900 truncate">{user?.firstName} {user?.lastName}</p>
                            <p className="text-xs text-secondary-500 truncate">{user?.email}</p>
                          </div>
                        </div>
                      </div>
                      <Link
                        to="/profile"
                        className="flex items-center gap-3 mx-2 mt-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <CircleUserRound className="w-5 h-5" />
                        <span className="flex-1">My Profile</span>
                        <ChevronDown className="w-4 h-4 -rotate-90 text-secondary-400" />
                      </Link>
                      <Link
                        to="/account/orders"
                        className="flex items-center gap-3 mx-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Package className="w-5 h-5" />
                        <span className="flex-1">Orders</span>
                        <ChevronDown className="w-4 h-4 -rotate-90 text-secondary-400" />
                      </Link>
                      <Link
                        to="/wishlist"
                        className="flex items-center gap-3 mx-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Heart className="w-5 h-5" />
                        Wishlist
                      </Link>
                      <Link
                        to="/account/addresses"
                        className="flex items-center gap-3 mx-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <MapPin className="w-5 h-5" />
                        Addresses
                      </Link>
                      <Link
                        to="/profile"
                        className="flex items-center gap-3 mx-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <Settings className="w-5 h-5" />
                        Edit profile
                      </Link>
                      <div className="my-2 border-t border-secondary-100" />
                      {(user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                        <Link
                          to="/admin"
                          className="flex items-center gap-3 mx-2 rounded-xl px-3 py-2.5 text-sm text-secondary-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <LayoutDashboard className="w-5 h-5" />
                          Admin Dashboard
                        </Link>
                      )}
                      <button
                        onClick={() => { setUserMenuOpen(false); logout(); }}
                        className="w-full flex items-center gap-3 mx-2 mb-2 rounded-xl px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-5 h-5" />
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link to="/login" className="hidden sm:block btn-ghost text-sm">
                    Log In
                  </Link>
                  <Link to="/register" className="btn-primary text-sm">
                    Sign Up
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Menu Button */}
            <button
              className="lg:hidden p-2 text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100 rounded-lg"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-secondary-200 bg-white animate-slide-down">
          <div className="container-custom py-4 space-y-4">
            {/* Mobile Search */}
            <form className="relative" onSubmit={submitSearch}>
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary-400" />
              <Input
                type="search"
                placeholder="Search products..."
                className="pl-12"
                value={searchText}
                onChange={event => setSearchText(event.target.value)}
              />
            </form>

            {/* Mobile Categories */}
            <div className="space-y-2">
              {categories.map(cat => (
                <Link
                  key={cat.slug}
                  to={`/products?category=${cat.slug}`}
                  className="flex items-center gap-3 px-3 py-3 text-secondary-700 hover:bg-secondary-50 hover:text-primary-600 rounded-lg transition-colors block"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span className="text-xl">{cat.icon}</span>
                  <span className="font-medium">{cat.name}</span>
                </Link>
              ))}
            </div>

            <hr className="border-secondary-200" />

            {/* Mobile User Actions */}
            {isAuthenticated ? (
              <div className="space-y-2">
                <Link to="/account" className="flex items-center gap-3 px-3 py-3 text-secondary-700 hover:bg-secondary-50 hover:text-primary-600 rounded-lg transition-colors block" onClick={() => setMobileMenuOpen(false)}>
                  <User className="w-5 h-5" />
                  <span>My Account</span>
                </Link>
                <Link to="/account/orders" className="flex items-center gap-3 px-3 py-3 text-secondary-700 hover:bg-secondary-50 hover:text-primary-600 rounded-lg transition-colors block" onClick={() => setMobileMenuOpen(false)}>
                  <Box className="w-5 h-5" />
                  <span>My Orders</span>
                </Link>
                <Link to="/wishlist" className="flex items-center gap-3 px-3 py-3 text-secondary-700 hover:bg-secondary-50 hover:text-primary-600 rounded-lg transition-colors block" onClick={() => setMobileMenuOpen(false)}>
                  <Heart className="w-5 h-5" />
                  <span>Wishlist</span>
                </Link>
                <button onClick={() => { void logout(); setMobileMenuOpen(false); }} className="w-full flex items-center gap-3 px-3 py-3 text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                  <User className="w-5 h-5" />
                  <span>Logout</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <Link to="/login" className="btn-secondary w-full justify-center" onClick={() => setMobileMenuOpen(false)}>Log In</Link>
                <Link to="/register" className="btn-primary w-full justify-center" onClick={() => setMobileMenuOpen(false)}>Sign Up</Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search Modal */}
      <Modal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        size="lg"
        title="Search Products"
      >
        <form className="relative" onSubmit={submitSearch}>
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 text-secondary-400" />
          <Input
            type="search"
            placeholder="Search products, brands, categories..."
            className="pl-12 pr-4 py-4 text-lg"
            autoFocus
            value={searchText}
            onChange={event => setSearchText(event.target.value)}
          />
          {searchText.trim().length >= 2 && <SearchSuggestions suggestions={suggestions} searching={searching} onSelect={() => { setSearchFocused(false); setSearchOpen(false); }} />}
        </form>
        <div className="mt-6">
          <h3 className="text-sm font-medium text-secondary-500 mb-3">Popular Categories</h3>
          <div className="flex flex-wrap gap-2">
            {categories.map(cat => (
              <Link
                key={cat.slug}
                to={`/products?category=${cat.slug}`}
                className="flex items-center gap-2 px-4 py-2 bg-secondary-50 hover:bg-primary-50 hover:text-primary-600 rounded-lg text-sm transition-colors"
                onClick={() => setSearchOpen(false)}
              >
                <span className="text-lg">{cat.icon}</span>
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      </Modal>

      {/* Cart backdrop sits behind the drawer so it cannot dim or intercept drawer controls. */}
      <div
        className={`fixed inset-0 bg-black/50 z-40 transition-opacity ${cartDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setCartDrawerOpen(false)}
        aria-hidden="true"
      />

      {/* Cart Drawer */}
      <div
        className={`fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-xl z-50 transform transition-transform duration-300 ease-in-out ${
          cartDrawerOpen ? 'translate-x-0' : 'translate-x-full'
        } ${cartDrawerOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
        role="dialog"
        aria-modal={cartDrawerOpen}
        aria-hidden={!cartDrawerOpen}
        aria-label="Shopping cart"
      >
        <div className="flex flex-col h-full">
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-secondary-200">
            <h2 className="text-lg font-semibold">Shopping Cart</h2>
            <button
              onClick={() => setCartDrawerOpen(false)}
              className="p-2 text-secondary-400 hover:text-secondary-600 rounded-lg hover:bg-secondary-100 transition-colors"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto p-4">
            {!cart || cart.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <ShoppingCart className="w-12 h-12 text-secondary-300 mb-4" />
                <h3 className="text-lg font-medium text-secondary-900 mb-1">Your cart is empty</h3>
                <p className="text-secondary-500 mb-6">Looks like you haven't added any products yet.</p>
                <Link to="/products" className="btn-primary">Continue Shopping</Link>
              </div>
            ) : (
              <div className="space-y-4">
                {cart?.items.map(item => (
                  <div key={item.id} className="flex gap-3">
                    <Link to={`/products/${item.product.id}`} className="relative w-20 h-20 flex-shrink-0 rounded-lg overflow-hidden bg-secondary-50">
                      {item.product.images?.[0] && (
                        <img
                          src={item.product.images[0].url}
                          alt={item.product.images[0].altText || item.product.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </Link>
                    <div className="flex-1 min-w-0">
                      <Link to={`/products/${item.product.id}`} className="font-medium text-sm text-secondary-900 hover:text-primary-600 line-clamp-2 block mb-1">
                        {item.product.name}
                      </Link>
                      <p className="text-sm text-secondary-500">${Number(item.unitPrice).toFixed(2)}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <button
                          onClick={() => item.quantity > 1 && updateQuantity(item.product.id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          className="w-8 h-8 rounded-lg border border-secondary-300 flex items-center justify-center hover:bg-secondary-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                          </svg>
                        </button>
                        <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                          className="w-8 h-8 rounded-lg border border-secondary-300 flex items-center justify-center hover:bg-secondary-50"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                        </button>
                        <button
                          onClick={() => removeFromCart(item.product.id)}
                          className="ml-auto text-red-500 hover:text-red-700 text-sm font-medium"
                        >
                          Remove
                        </button>
                      </div>
                      <p className="text-sm font-semibold text-secondary-900 mt-1">${(Number(item.unitPrice) * item.quantity).toFixed(2)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Cart Summary */}
            <div className="border-t border-secondary-200 p-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-secondary-600">Subtotal</span>
                <span className="font-medium text-secondary-900">${cart?.subtotal ? Number(cart.subtotal).toFixed(2) : '0.00'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-secondary-600">Estimated Tax</span>
                <span className="font-medium text-secondary-900">${((cart?.subtotal ? Number(cart.subtotal) : 0) * 0.08).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-secondary-600">Shipping</span>
                <span className="font-medium text-secondary-900">
                  {(cart?.subtotal ? Number(cart.subtotal) : 0) >= 100 ? 'FREE' : '$9.99'}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold border-t border-secondary-200 pt-2">
                <span>Total</span>
                <span>${(((cart?.subtotal ? Number(cart.subtotal) : 0) * 1.08) + ((cart?.subtotal ? Number(cart.subtotal) : 0) >= 100 ? 0 : 9.99)).toFixed(2)}</span>
              </div>
              <Link to={isAuthenticated ? '/checkout' : '/login?redirect=%2Fcheckout'} className="btn-primary w-full justify-center py-3" onClick={() => setCartDrawerOpen(false)}>
                Proceed to Checkout
              </Link>
              <Link to="/cart" className="btn-outline w-full justify-center py-3" onClick={() => setCartDrawerOpen(false)}>
                View Cart
              </Link>
            </div>
          </div>
        </div>

      </div>
    </header>
  );
}

function SearchSuggestions({
  suggestions,
  searching,
  onSelect,
}: {
  suggestions: Array<{ id: string; slug: string; name: string; price: number | string; images?: Array<{ url: string }> }>;
  searching: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="absolute left-0 right-0 top-full z-[60] mt-2 overflow-hidden rounded-xl border border-secondary-200 bg-white shadow-xl">
      {searching && <p className="px-4 py-3 text-sm text-secondary-500">Searching products…</p>}
      {!searching && suggestions.length === 0 && <p className="px-4 py-3 text-sm text-secondary-500">No matching products found.</p>}
      {!searching && suggestions.map(product => (
        <Link key={product.id} to={`/products/${product.id}`} onClick={onSelect} className="flex items-center gap-3 px-4 py-3 hover:bg-secondary-50">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-secondary-100">
            {product.images?.[0]?.url && <img src={product.images[0].url} alt="" className="h-full w-full object-cover" />}
          </div>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-secondary-800">{product.name}</span>
          <span className="text-sm text-secondary-600">${Number(product.price).toFixed(2)}</span>
        </Link>
      ))}
    </div>
  );
}
