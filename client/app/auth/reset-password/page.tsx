'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    setToken(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
    <section className="w-full max-w-md rounded-lg bg-white p-8 shadow">
      <h1 className="text-2xl font-bold mb-4">Choose a new password</h1>
      {!done && <form className="space-y-4" onSubmit={async e => {
        e.preventDefault(); setMessage('');
        if (!token) { setMessage('Open the complete reset link from your email, or request a new link.'); return; }
        if (password !== confirmation) { setMessage('Passwords must match.'); return; }
        setBusy(true);
        try { const response = await api.post('/auth/reset-password', { token, password }); useAuthStore.getState().clearAuth(); setMessage(response.data.message); setDone(true); }
        catch (err: any) { setMessage(err.response?.data?.error || 'Unable to reset password. Please try again.'); }
        finally { setBusy(false); }
      }}>
        <label className="block">New password<input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full rounded border p-3" /></label>
        <label className="block">Confirm password<input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-1 w-full rounded border p-3" /></label>
        <button disabled={busy} className="w-full rounded bg-primary-600 p-3 text-white disabled:opacity-50">{busy ? 'Saving...' : 'Change password'}</button>
      </form>}
      {message && <p role="status" className="mt-4">{message}</p>}
      <Link href={done ? '/auth/login' : '/auth/forgot-password'} className="mt-4 inline-block text-primary-600 underline">{done ? 'Log in' : 'Request a new reset link'}</Link>
    </section>
  </main>;
}
