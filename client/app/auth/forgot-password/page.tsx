'use client';

import { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
    <section className="w-full max-w-md rounded-lg bg-white p-8 shadow">
      <h1 className="text-2xl font-bold mb-4">Reset your password</h1>
      <form className="space-y-4" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setMessage('');
        try { const response = await api.post('/auth/forgot-password', { email }); setMessage(response.data.message); }
        catch (err: any) { setMessage(err.response?.data?.error || 'Unable to send reset instructions. Please try again.'); }
        finally { setBusy(false); }
      }}>
        <label className="block">Email<input type="email" required autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded border p-3" /></label>
        <button disabled={busy} className="w-full rounded bg-primary-600 p-3 text-white disabled:opacity-50">{busy ? 'Sending...' : 'Send reset instructions'}</button>
      </form>
      {message && <p role="status" className="mt-4">{message}</p>}
      <Link href="/auth/login" className="mt-4 inline-block text-primary-600 underline">Back to login</Link>
    </section>
  </main>;
}
