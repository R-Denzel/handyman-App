'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import AuthLayout, { IconField } from '@/components/ui/AuthLayout';
import Icon from '@/components/ui/Icon';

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
    <AuthLayout
      eyebrow="Account recovery"
      tagline="Almost done"
      title="New password"
      subtitle="Choose a password with at least 8 characters."
      footer={<Link href="/auth/login" className="font-bold text-primary-700 hover:underline">Back to sign in</Link>}
    >
      {error && <div role="alert" className="alert-error mb-4">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <IconField id="password" label="New password" type="password" autoComplete="new-password" required minLength={8} placeholder="At least 8 characters"
          icon={<Icon name="lock" />} value={password} onChange={(event) => setPassword(event.target.value)} />
        <IconField id="confirmPassword" label="Confirm password" type="password" autoComplete="new-password" required minLength={8} placeholder="Type it again"
          icon={<Icon name="lock" />} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Saving…' : 'Reset password'}
        </button>
      </form>
    </AuthLayout>
  );
}
