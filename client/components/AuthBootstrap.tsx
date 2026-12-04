'use client';

import { useEffect } from 'react';
import api from '@/lib/api';
import { useAuthStore, type User } from '@/lib/store';

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    (user.role === 'CUSTOMER' || user.role === 'HANDYMAN')
  );
}

export default function AuthBootstrap() {
  const { setAuth, setAuthReady, clearAuth } = useAuthStore();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setAuthReady(true);
      return;
    }

    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const user: unknown = JSON.parse(storedUser);
        if (isUser(user)) setAuth(user, token);
        else localStorage.removeItem('user');
      } catch {
        localStorage.removeItem('user');
      }
    }

    api.get('/auth/me')
      .then((response) => setAuth(response.data.user, token))
      .catch((error) => {
        if (error.response?.status === 401) clearAuth();
      })
      .finally(() => setAuthReady(true));
  }, [clearAuth, setAuth, setAuthReady]);

  return null;
}
