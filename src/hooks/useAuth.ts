// FILE 2: src/hooks/useAuth.ts
// Authentication hook
// ============================================

import { useState, useCallback } from 'react';
import { apiClient } from '@/api/client';

export interface User {
  userId: string;
  email: string;
  role: 'guest' | 'customer' | 'merchant' | 'admin';
}

export interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  guestLogin: (email?: string) => Promise<void>;
  merchantRegister: (data: MerchantRegisterData) => Promise<void>;
  merchantLogin: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  error: string | null;
}

export interface MerchantRegisterData {
  email: string;
  password: string;
  fullName: string;
  mobileNumber: string;
  businessName: string;
  panNumber?: string;
  gstNumber?: string;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guestLogin = useCallback(async (email?: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.post<unknown>('/auth/guest-login', { email });

      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        setUser({
          userId: response.data.user.id,
          email: response.data.user.email,
          role: 'guest',
        });
      } else {
        setError(response.error || 'Guest login failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest login failed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const merchantRegister = useCallback(async (data: MerchantRegisterData) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.post<unknown>('/auth/merchant-register', data);

      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        setUser({
          userId: response.data.user.id,
          email: response.data.user.email,
          role: 'merchant',
        });
      } else {
        setError(response.error || 'Registration failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const merchantLogin = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiClient.post<unknown>('/auth/merchant-login', {
        email,
        password,
      });

      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        setUser({
          userId: response.data.user.id,
          email: response.data.user.email,
          role: 'merchant',
        });
      } else {
        setError(response.error || 'Login failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);

    try {
      await apiClient.post('/auth/logout', {});
      apiClient.clearToken();
      setUser(null);
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    guestLogin,
    merchantRegister,
    merchantLogin,
    logout,
    error,
  };
}