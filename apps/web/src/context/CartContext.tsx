// Cart Context - Global shopping cart state management

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Cart } from '@ecommerce/shared-types';
import { apiClient } from '../services/api';
import { useAuth } from './AuthContext';

interface CartContextType {
  cart: Cart | null;
  loading: boolean;
  loadError: string | null;
  itemCount: number;
  subtotal: number;
  fetchCart: () => Promise<void>;
  addToCart: (productId: string, quantity: number) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeFromCart: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  applyCoupon: (code: string) => Promise<{ discountAmount: number; coupon: any }>;
  removeCoupon: () => Promise<void>;
  getSummary: () => Promise<any>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchCart = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const response = await apiClient.cart.get();
      if (response.data.success) {
        setCart(response.data.data.cart);
      }
    } catch (error) {
      console.error('Failed to fetch cart:', error);
      setCart(null);
      setLoadError('Could not load your cart. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Wait for auth initialization, then issue one cart request. This avoids a
  // guest-cart GET racing with the signed-in cart merge and overwriting it.
  useEffect(() => {
    if (authLoading) return;
    let active = true;

    const loadCart = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const response = isAuthenticated
          ? await apiClient.cart.merge()
          : await apiClient.cart.get();
        if (active && response.data.success) setCart(response.data.data.cart);
      } catch (error) {
        console.error('Failed to fetch cart:', error);
        if (isAuthenticated) {
          try {
            const response = await apiClient.cart.get();
            if (active && response.data.success) setCart(response.data.data.cart);
          } catch {
            if (active) {
              setCart(null);
              setLoadError('Could not load your cart. Check your connection and try again.');
            }
          }
        } else if (active) {
          setCart(null);
          setLoadError('Could not load your cart. Check your connection and try again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadCart();
    return () => { active = false; };
  }, [authLoading, isAuthenticated]);

  const addToCart = useCallback(async (productId: string, quantity: number) => {
    try {
      const response = await apiClient.cart.addItem(productId, quantity);
      if (response.data.success) {
        setCart(response.data.data.cart);
      }
    } catch (error) {
      console.error('Failed to add to cart:', error);
      throw error;
    }
  }, []);

  const updateQuantity = useCallback(async (productId: string, quantity: number) => {
    if (quantity <= 0) {
      await removeFromCart(productId);
      return;
    }

    try {
      const response = await apiClient.cart.updateItem(productId, quantity);
      if (response.data.success) {
        setCart(response.data.data.cart);
      }
    } catch (error) {
      console.error('Failed to update cart:', error);
      throw error;
    }
  }, []);

  const removeFromCart = useCallback(async (productId: string) => {
    try {
      const response = await apiClient.cart.removeItem(productId);
      if (response.data.success) {
        setCart(response.data.data.cart);
      }
    } catch (error) {
      console.error('Failed to remove from cart:', error);
      throw error;
    }
  }, []);

  const clearCart = useCallback(async () => {
    try {
      await apiClient.cart.clear();
      setCart(null);
    } catch (error) {
      console.error('Failed to clear cart:', error);
      throw error;
    }
  }, []);

  const applyCoupon = useCallback(async (code: string) => {
    try {
      const response = await apiClient.cart.applyCoupon(code);
      if (response.data.success) {
        setCart(response.data.data.cart);
        return { discountAmount: response.data.data.discountAmount, coupon: response.data.data.coupon };
      }
      throw new Error('Failed to apply coupon');
    } catch (error) {
      console.error('Failed to apply coupon:', error);
      throw error;
    }
  }, []);

  const removeCoupon = useCallback(async () => {
    try {
      const response = await apiClient.cart.removeCoupon();
      if (response.data.success) {
        setCart(response.data.data.cart);
      }
    } catch (error) {
      console.error('Failed to remove coupon:', error);
      throw error;
    }
  }, []);

  const getSummary = useCallback(async () => {
    try {
      const response = await apiClient.cart.getSummary();
      return response.data.data;
    } catch (error) {
      console.error('Failed to get cart summary:', error);
      throw error;
    }
  }, []);

  const itemCount = cart?.itemCount || 0;
  const subtotal = cart?.subtotal || 0;

  return (
    <CartContext.Provider value={{
      cart,
      loading,
      loadError,
      itemCount,
      subtotal,
      fetchCart,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      applyCoupon,
      removeCoupon,
      getSummary,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
