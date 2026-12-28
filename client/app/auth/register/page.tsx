'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import AuthLayout, { IconField } from '@/components/ui/AuthLayout';
import GoogleSignIn from '@/components/GoogleSignIn';
import Icon from '@/components/ui/Icon';

export default function RegisterPage() {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'CUSTOMER' as 'CUSTOMER' | 'HANDYMAN',
  });
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // "Join as a handyman" links open this page with the handyman role chosen.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('role') === 'handyman') {
      setFormData((previous) => ({ ...previous, role: 'HANDYMAN' }));
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await api.post('/auth/register', { ...formData, acceptTerms });
      setAuth(response.data.user, response.data.token);
      router.push(response.data.user.role === 'CUSTOMER' ? '/customer/dashboard' : '/handyman/profile');
    } catch (err: any) {
      if (err.code === 'ERR_NETWORK') {
        setError('Cannot reach the HandyMan server. Please make sure the app backend is running.');
      } else {
        setError(err.response?.data?.error || 'Registration failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const isHandyman = formData.role === 'HANDYMAN';

  return (
    <AuthLayout
      tagline="Book local pros in minutes"
      firstPhoto="electrician"
      title="Create Account"
      subtitle={isHandyman ? 'Offer your skills to customers near you.' : 'Get help with repairs around your home.'}
      footer={<>Already have an account? <Link href="/auth/login" className="font-bold text-primary-700 hover:underline">Sign in</Link></>}
    >
      {error && <div role="alert" className="alert-error mb-4">{error}</div>}

      <div role="radiogroup" aria-label="I am a" className="mb-5 grid grid-cols-2 gap-1 rounded-full border border-slate-200/80 bg-white p-1">
        {([
          ['CUSTOMER', 'Homeowner'],
          ['HANDYMAN', 'Handyman'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={formData.role === value}
            onClick={() => setFormData({ ...formData, role: value })}
            className={`rounded-full py-2.5 text-[15px] font-bold transition ${formData.role === value ? 'bg-primary-400 text-[#261a00] shadow-amber' : 'text-slate-600 hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <IconField id="name" label="Full name" type="text" autoComplete="name" required placeholder="Your full name" icon={<Icon name="user" />}
          value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
        <IconField id="email" label="Email" type="email" autoComplete="email" required placeholder="you@example.com" icon={<Icon name="mail" />}
          value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
        <IconField id="phone" label={isHandyman ? 'Phone' : 'Phone (optional)'} type="tel" autoComplete="tel" placeholder="e.g. 0700 000000" icon={<Icon name="phone" />}
          value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
        <IconField
          id="password"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="At least 8 characters"
          icon={<Icon name="lock" />}
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          right={
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="text-slate-500 hover:text-ink">
              <Icon name={showPassword ? 'eyeOff' : 'eye'} />
            </button>
          }
        />
        <label className="flex items-start gap-3 text-sm leading-6 text-slate-700">
          <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary-500" />
          <span>I am 18 or over, and I agree to the <Link href="/terms" className="font-bold text-primary-700 hover:underline">terms of use</Link> and <Link href="/privacy" className="font-bold text-primary-700 hover:underline">privacy policy</Link>.</span>
        </label>
        <button type="submit" disabled={loading} className="btn-primary mt-2 w-full">
          {loading ? 'Creating account…' : isHandyman ? 'Create handyman account' : 'Create account'}
        </button>
      </form>
      <GoogleSignIn role={formData.role} />
    </AuthLayout>
  );
}
