'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const restore = async () => {
      setError(false);
      const token = localStorage.getItem('token');
      if (!token) { setReady(true); return; }
      try {
        const { data } = await api.get('/auth/me');
        if (active) { useAuthStore.getState().setAuth(data.user, token); setReady(true); }
      } catch (err: any) {
        if (!active) return;
        if (err.response?.status === 401) {
          useAuthStore.getState().clearAuth();
          setReady(true);
        } else setError(true);
      }
    };
    restore();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    const interceptor = api.interceptors.response.use(response => response, error => {
      if (error.response?.status === 401 && useAuthStore.getState().user) {
        useAuthStore.getState().clearAuth();
      }
      return Promise.reject(error);
    });
    return () => api.interceptors.response.eject(interceptor);
  }, []);

  if (!ready) return <main className="min-h-screen flex flex-col items-center justify-center gap-4" aria-live="polite">
    <p>{error ? 'Unable to restore your session. Check your connection.' : 'Loading your session...'}</p>
    {error && <button className="text-primary-600 underline" onClick={() => setAttempt(value => value + 1)}>Try again</button>}
  </main>;
  return <>{children}</>;
}
