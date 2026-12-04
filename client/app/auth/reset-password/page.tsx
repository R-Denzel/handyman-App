'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) {
      setError('This reset link is invalid or has expired.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/password-reset/confirm', { token, password });
      router.replace('/auth/login?passwordReset=success');
    } catch (requestError: any) {
      setError(requestError.response?.data?.error || 'Could not reset the password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fbfaf7] px-5 py-10">
      <section className="w-full max-w-md rounded-[24px] border border-slate-100 bg-white p-7 shadow-[0_24px_70px_rgba(15,23,42,.08)] sm:p-9">
        <p className="text-sm font-bold text-primary-600">Account recovery</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight">Choose a new password</h1>

        {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold text-slate-700">New password</label>
            <input
              type="password"
              id="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">Use at least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-bold text-slate-700">Confirm new password</label>
            <input
              type="password"
              id="confirmPassword"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-primary-600 py-3 font-extrabold text-white transition hover:bg-primary-700 disabled:opacity-50"
          >
            {loading ? 'Updating...' : 'Reset password'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          <Link href="/auth/login" className="font-bold text-primary-600 hover:underline">Back to login</Link>
        </p>
      </section>
    </main>
  );
}
