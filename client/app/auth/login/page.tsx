'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { afterSignIn } from '@/lib/afterSignIn';
import { LegalLinks } from '@/components/legal/LegalPage';
import AuthLayout, { IconField } from '@/components/ui/AuthLayout';
import GoogleSignIn from '@/components/GoogleSignIn';
import Icon from '@/components/ui/Icon';

export default function LoginPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('passwordReset') === 'success') {
      setSuccess('Your password has been reset. You can now sign in.');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/login', formData);
      setAuth(response.data.user, response.data.token);
      router.push(afterSignIn(response.data.user));
    } catch (err: any) {
      if (err.code === 'ERR_NETWORK') {
        setError('Cannot reach the HandyMan server. Please make sure the app backend is running.');
      } else {
        setError(err.response?.data?.error || 'Sign in failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome Back"
      subtitle="Sign in to request trusted home repairs and follow your jobs."
      footer={<>New to HandyMan? <Link href="/auth/register" className="font-bold text-primary-700 hover:underline">Create an account</Link></>}
    >
      {error && <div role="alert" className="alert-error mb-4">{error}</div>}
      {success && <div role="status" className="alert-success mb-4">{success}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <IconField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          icon={<Icon name="mail" />}
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
        />
        <IconField
          id="password"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          placeholder="Enter your password"
          icon={<Icon name="lock" />}
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          labelRight={<Link href="/auth/forgot-password" className="text-sm font-semibold text-primary-700 hover:underline">Forgot password?</Link>}
          right={
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="text-slate-500 hover:text-ink">
              <Icon name={showPassword ? 'eyeOff' : 'eye'} />
            </button>
          }
        />
        <button type="submit" disabled={loading} className="btn-primary mt-2 w-full">
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
      <GoogleSignIn />
      <LegalLinks className="mt-8" />
    </AuthLayout>
  );
}
