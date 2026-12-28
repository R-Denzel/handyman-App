'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { TERMS_VERSION } from '@/lib/legal';

// These stay reachable so people can read before agreeing, or leave instead.
const OPEN_PATHS = ['/privacy', '/terms', '/delete-account'];

/** Asks signed-in people to agree to the current terms (new Google accounts, or after a change). */
export default function TermsGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, updateUser, clearAuth } = useAuthStore();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // undefined means the server has not told us yet, so don't flash the question.
  if (!user || user.termsVersion === undefined || user.termsVersion === TERMS_VERSION) return null;
  if (OPEN_PATHS.some((path) => pathname?.startsWith(path))) return null;

  const agree = async () => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post('/account/accept-terms', { version: TERMS_VERSION });
      updateUser({ termsVersion: data.termsVersion });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save that. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-ink/50 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="terms-title">
      <div className="w-full max-w-md rounded-t-[2rem] bg-gradient-to-b from-[#f8f9ff] to-[#fbefd2] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[2rem]">
        <h2 id="terms-title" className="text-xl font-bold">Before you continue</h2>
        <p className="mt-2 text-[15px] leading-7 text-slate-700">
          Please read our <Link href="/terms" className="font-bold text-primary-700 underline">terms of use</Link> and{' '}
          <Link href="/privacy" className="font-bold text-primary-700 underline">privacy policy</Link>. They cover how we use your
          location, chats and account details, and the rules for treating people well.
        </p>
        {error && <p role="alert" className="alert-error mt-3">{error}</p>}
        <button type="button" autoFocus onClick={agree} disabled={saving} className="btn-primary mt-5 w-full">{saving ? 'Saving…' : 'I’m 18 or over and I agree'}</button>
        <button type="button" onClick={() => { clearAuth(); router.push('/'); }} className="mt-2 w-full py-2 text-sm font-semibold text-slate-600">Not now, sign out</button>
        <Link href="/delete-account" className="block py-2 text-center text-sm font-semibold text-slate-600 hover:underline">Delete my account</Link>
      </div>
    </div>
  );
}
