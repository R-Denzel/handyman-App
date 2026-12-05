'use client';

import { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import AuthLayout, { IconField } from '@/components/ui/AuthLayout';
import Icon from '@/components/ui/Icon';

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
    <AuthLayout
      eyebrow="Account recovery"
      tagline="We'll get you back in"
      title="Forgot password?"
      subtitle="Enter your account email and we'll send a reset link."
      footer={<Link href="/auth/login" className="font-bold text-primary-700 hover:underline">Back to sign in</Link>}
    >
      {error && <div role="alert" className="alert-error mb-4">{error}</div>}
      {message && <div role="status" className="alert-success mb-4">{message}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <IconField id="email" label="Email" type="email" autoComplete="email" required placeholder="you@example.com" icon={<Icon name="mail" />}
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthLayout>
  );
}
