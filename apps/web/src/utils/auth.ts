// Auth Utilities - Token management and authentication helpers

import { API_BASE_URL } from '../config/api';
import { csrfHeaders, resetCsrfToken } from './csrf';
import { readApiResponse } from './apiResponse';

// Remove tokens persisted by older app versions; active auth uses HTTP-only cookies.
const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'user';

// Clear tokens
export function clearAuthTokens(): void {
  resetCsrfToken();
  if (typeof window === 'undefined') return;

  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// Get stored user
export function getStoredUser(): any {
  if (typeof window === 'undefined') return null;

  const userStr = localStorage.getItem(USER_KEY);
  if (!userStr) return null;

  try {
    return JSON.parse(userStr);
  } catch {
    return null;
  }
}

// Store user
export function setStoredUser(user: any): void {
  if (typeof window === 'undefined') return;

  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

// Check if user is authenticated
export function isAuthenticated(): boolean {
  return !!getStoredUser();
}

// Refresh the HTTP-only cookies. The bearer token stays out of browser storage.
export async function refreshAccessToken(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...await csrfHeaders(),
      },
    });

    if (!response.ok) return false;

    const data = await readApiResponse(response);
    return Boolean(data.success);
  } catch {
    return false;
  }
}

// Initialize auth state from cookies on app load
export async function initializeAuth(): Promise<boolean> {
  try {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);

    const loadCurrentUser = () => fetch(`${API_BASE_URL}/auth/me`, { credentials: 'include' });
    let response = await loadCurrentUser();
    if (response.status === 401 && await refreshAccessToken()) response = await loadCurrentUser();

    if (response.ok) {
      const data = await readApiResponse(response);
      if (data.success && data.data?.user) {
        localStorage.setItem(USER_KEY, JSON.stringify(data.data.user));
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

// Logout function
export async function logout(): Promise<void> {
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
  }
}

// Get user role
export function getUserRole(): string | null {
  const user = getStoredUser();
  return user?.role || null;
}

// Check if user has role
export function hasRole(role: string | string[]): boolean {
  const userRole = getUserRole();
  if (!userRole) return false;

  if (Array.isArray(role)) {
    return role.includes(userRole);
  }
  return userRole === role;
}

// Check if user is admin
export function isAdmin(): boolean {
  return hasRole(['ADMIN', 'SUPER_ADMIN']);
}

// Check if user is super admin
export function isSuperAdmin(): boolean {
  return hasRole('SUPER_ADMIN');
}
