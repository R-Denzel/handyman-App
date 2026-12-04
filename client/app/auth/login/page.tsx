'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('passwordReset') === 'success') {
      setSuccess('Your password has been reset. You can now log in.');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', formData);
      setAuth(response.data.user, response.data.token);

      if (response.data.user.role === 'CUSTOMER') {
        router.push('/customer/dashboard');
      } else {
        router.push('/handyman/dashboard');
      }
    } catch (err: any) {
      if (err.code === 'ERR_NETWORK') {
        setError('Cannot reach the Handy server. Please make sure the app backend is running.');
      } else {
        setError(err.response?.data?.error || 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-[#fbfaf7] lg:grid-cols-[1fr_1fr]">
      <section className="hidden lg:flex flex-col justify-between bg-slate-950 p-12 text-white">
        <Link href="/" className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-600 text-xl font-black">H</div>
          <span className="text-xl font-extrabold">Handy</span>
        </Link>
        <div className="max-w-lg">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-orange-300">Home help, handled</p>
          <h2 className="mt-4 text-5xl font-black leading-tight">The right professional is closer than you think.</h2>
        </div>
        <p className="text-sm text-slate-400">Trusted repairs. Live updates. Real peace of mind.</p>
      </section>
      <section className="flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md rounded-[24px] border border-slate-100 bg-white p-7 shadow-[0_24px_70px_rgba(15,23,42,.08)] sm:p-9">
        <div className="mb-8">
          <p className="text-sm font-bold text-primary-600">Welcome back</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Log in to Handy</h1>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-bold text-slate-700">
              Email
            </label>
            <input
              type="email"
              id="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-bold text-slate-700">
              Password
            </label>
            <input
              type="password"
              id="password"
              required
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
            />
            <div className="mt-2 text-right">
              <Link href="/auth/forgot-password" className="text-sm font-semibold text-primary-600 hover:underline">
                Forgot password?
              </Link>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-primary-600 py-3 font-extrabold text-white hover:bg-primary-700 transition disabled:opacity-50"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-gray-600">
          Don't have an account?{' '}
          <Link href="/auth/register" className="text-primary-600 hover:underline">
            Sign up
          </Link>
        </p>
      </div>
      </section>
    </main>
  );
}


