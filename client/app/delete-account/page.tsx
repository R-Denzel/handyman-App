'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { Screen, TopBar } from '@/components/ui/Screen';
import { EmailLink, LegalLinks } from '@/components/legal/LegalPage';

// Public page (Google Play links to it) that also does the deletion once signed in.
export default function DeleteAccountPage() {
  const { user, authReady, clearAuth } = useAuthStore();
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady || !user?.id) return;
    api.get('/account')
      .then(({ data }) => setHasPassword(data.hasPassword))
      .catch(() => setError('Could not load your account. Check your connection and reload.'));
  }, [authReady, user?.id]);

  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setDeleting(true);
    try {
      await api.delete('/account', { data: { confirm: confirm.trim().toUpperCase(), password } });
      setDeleted(true);
      clearAuth();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not delete your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  if (deleted) {
    return (
      <Screen>
        <TopBar title="Account deleted" />
        <section role="status" className="glass-card mt-6 p-6 text-center">
          <h2 className="text-xl font-bold">Your account is deleted</h2>
          <p className="mt-2 text-sm text-slate-600">Your personal data has been removed from HandyMan. You can sign up again at any time.</p>
          <Link href="/" className="btn-primary mt-5 w-full">Done</Link>
        </section>
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar back={true} title="Delete account" />

      <section className="glass-card mt-2 space-y-3 p-5 text-[15px] leading-7 text-slate-700">
        <h2 className="text-lg font-bold text-ink">Delete your HandyMan account and data</h2>
        <p>This happens straight away and cannot be undone.</p>
        <div>
          <p className="font-bold text-ink">What is deleted</p>
          <ul className="ml-5 list-disc">
            <li>Your name, email, phone, password and Google connection</li>
            <li>Your profile, saved location and address</li>
            <li>Your job descriptions and places, chats and written reviews</li>
          </ul>
        </div>
        <div>
          <p className="font-bold text-ink">What is kept</p>
          <ul className="ml-5 list-disc">
            <li>For people you worked with: the service, dates, price and star rating of the job, shown as “Deleted user”</li>
            <li>Safety reports about an account, with any messages attached to them, for up to 12 months</li>
            <li>Provider backups, for up to about 30 days</li>
          </ul>
        </div>
        <p>Jobs that are not finished are cancelled. If you are a handyman, jobs you have not started go back to the customer.</p>
      </section>

      {error && <p role="alert" className="alert-error mt-4">{error}</p>}

      {authReady && !user && (
        <section className="glass-card mt-4 space-y-3 p-5">
          <h2 className="font-bold">Sign in to continue</h2>
          <p className="text-sm text-slate-600">Sign in so we know the account is yours. You will come back to this page.</p>
          <Link href="/auth/login?next=/delete-account" className="btn-primary w-full">Sign in to delete</Link>
          <p className="text-sm text-slate-600">Can’t sign in? Email <EmailLink /> from the address on your account and we will delete it within 30 days.</p>
        </section>
      )}

      {user && hasPassword !== null && (
        <form onSubmit={deleteAccount} className="glass-card mt-4 space-y-4 p-5">
          <p className="text-sm text-slate-600">Signed in as <strong className="text-ink">{user.email}</strong></p>
          {hasPassword && (
            <div>
              <label htmlFor="delete-password" className="field-label">Password</label>
              <input id="delete-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
            </div>
          )}
          <div>
            <label htmlFor="delete-confirm" className="field-label">Type DELETE to confirm</label>
            <input id="delete-confirm" autoComplete="off" autoCapitalize="characters" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field" />
          </div>
          <button type="submit" disabled={deleting || confirm.trim().toUpperCase() !== 'DELETE'} className="inline-flex w-full items-center justify-center rounded-full bg-red-600 px-6 py-3.5 text-[15px] font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
            {deleting ? 'Deleting…' : 'Delete my account for good'}
          </button>
        </form>
      )}

      <LegalLinks className="mt-6" />
    </Screen>
  );
}
