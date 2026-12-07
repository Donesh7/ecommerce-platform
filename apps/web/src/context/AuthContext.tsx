// Auth Context - Global authentication state management

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from '@ecommerce/shared-types';
import { initializeAuth, getStoredUser, clearAuthTokens, setStoredUser } from '../utils/auth';
import { API_BASE_URL } from '../config/api';
import { csrfHeaders } from '../utils/csrf';
import { readApiResponse } from '../utils/apiResponse';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  register: (data: { email: string; password: string; firstName: string; lastName: string; phone?: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Initialize auth on mount
  useEffect(() => {
    const initAuth = async () => {
      const initialized = await initializeAuth();
      if (initialized) {
        const storedUser = getStoredUser();
        setUser(storedUser);
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  // Login function
  const login = useCallback(async (email: string, password: string, rememberMe?: boolean) => {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...await csrfHeaders() },
      body: JSON.stringify({ email, password, rememberMe }),
    });

    const data = await readApiResponse(response);

    if (!response.ok || !data.success) {
      throw new Error(data.error?.message || 'Login failed');
    }

    setStoredUser(data.data.user);
    setUser(data.data.user);
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const response = await fetch(`${API_BASE_URL}/auth/google`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...await csrfHeaders() },
      body: JSON.stringify({ credential }),
    });
    const data = await readApiResponse(response);
    if (!response.ok || !data.success) {
      throw new Error(data.error?.message || 'Google sign-in failed');
    }
    setStoredUser(data.data.user);
    setUser(data.data.user);
  }, []);

  // Register function
  const register = useCallback(async (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }): Promise<void> => {
    const response = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...await csrfHeaders() },
      body: JSON.stringify(data),
    });

    const result = await readApiResponse(response);

    if (!response.ok || !result.success) {
      throw new Error(result.error?.message || 'Registration failed');
    }

  }, []);

  // Logout function
  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: await csrfHeaders(),
      });
    } catch {
      // Ignore errors
    } finally {
      clearAuthTokens();
      setUser(null);
    }
  }, []);

  // Refresh user data
  const refreshUser = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/me`, {
        credentials: 'include',
      });

      if (response.ok) {
        const data = await readApiResponse(response);
        if (data.success && data.data?.user) {
          setStoredUser(data.data.user);
          setUser(data.data.user);
        }
      }
    } catch {
      // Ignore errors
    }
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      isAuthenticated: !!user,
      login,
      loginWithGoogle,
      register,
      logout,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
