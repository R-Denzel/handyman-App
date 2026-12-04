'use client';

import { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage('');
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/password-reset/request', { email });
      setMessage(response.data.message);
    } catch (requestError: any) {
      setError(requestError.response?.data?.error || 'Could not request a password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fbfaf7] px-5 py-10">
      <section className="w-full max-w-md rounded-[24px] border border-slate-100 bg-white p-7 shadow-[0_24px_70px_rgba(15,23,42,.08)] sm:p-9">
        <p className="text-sm font-bold text-primary-600">Account recovery</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight">Forgot your password?</h1>
        <p className="mt-3 text-sm text-slate-600">Enter your account email and we&apos;ll send a password reset link.</p>

        {error && <div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {message && <div role="status" className="mt-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{message}</div>}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-bold text-slate-700">Email</label>
            <input
              type="email"
              id="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-primary-600 py-3 font-extrabold text-white transition hover:bg-primary-700 disabled:opacity-50"
          >
            {loading ? 'Sending...' : 'Send reset link'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Remembered it? <Link href="/auth/login" className="font-bold text-primary-600 hover:underline">Log in</Link>
        </p>
      </section>
    </main>
  );
}
