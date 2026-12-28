'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore, type User } from '@/lib/store';
import { afterSignIn } from '@/lib/afterSignIn';
import { IconField } from '@/components/ui/AuthLayout';
import Icon from '@/components/ui/Icon';

type Role = User['role'];
type Step =
  | { kind: 'button' }
  | { kind: 'role'; credential: string; email: string }
  | { kind: 'password'; credential: string; email: string };

let scriptPromise: Promise<void> | null = null;

function loadGoogleScript() {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scriptPromise = null; // let the next visit to the page try again
      reject(new Error('Google sign-in did not load'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

// Google refuses to run inside app web views, so the iOS/Android apps need a native plugin instead.
const inNativeApp = () =>
  Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

/**
 * "Continue with Google", shown only when the server has a Google client ID.
 * New people pick a role first (unless the page already knows it); an existing
 * password account asks for its password once before it is connected.
 */
export default function GoogleSignIn({ role }: { role?: Role }) {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>({ kind: 'button' });
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = useCallback(async (credential: string, extra: { role?: Role; password?: string }) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/google', { credential, ...extra });
      setAuth(data.user, data.token);
      router.push(afterSignIn(data.user, data.created && data.user.role === 'HANDYMAN' ? '/handyman/profile' : undefined));
    } catch (err: any) {
      const reply = err.response?.data;
      if (reply?.code === 'ROLE_REQUIRED') {
        setStep({ kind: 'role', credential, email: reply.email });
      } else if (reply?.code === 'PASSWORD_REQUIRED') {
        setStep({ kind: 'password', credential, email: reply.email });
      } else {
        // The Google token lasts an hour; if it is no longer accepted, start over.
        if (err.response?.status === 401 && reply?.code !== 'WRONG_PASSWORD') setStep({ kind: 'button' });
        setError(err.code === 'ERR_NETWORK' ? 'Cannot reach the HandyMan server. Please try again.' : reply?.error || 'Google sign-in failed');
      }
    } finally {
      setLoading(false);
    }
  }, [router, setAuth]);

  // Google keeps the first callback it is given, so read the latest props through a ref.
  const onCredential = useRef<(credential: string) => void>(() => {});
  useEffect(() => {
    onCredential.current = (credential) => submit(credential, { role });
  }, [submit, role]);

  useEffect(() => {
    if (inNativeApp()) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/auth/google');
        if (!data.clientId || cancelled) return;
        await loadGoogleScript();
        if (cancelled || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: data.clientId,
          callback: ({ credential }) => onCredential.current(credential),
        });
        setReady(true);
      } catch {
        // Email and password still work, so leave the button out.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const showButton = ready && step.kind === 'button';
  useEffect(() => {
    const parent = buttonRef.current;
    if (!showButton || !parent) return;
    parent.replaceChildren();
    window.google?.accounts.id.renderButton(parent, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      width: Math.min(parent.offsetWidth, 400),
    });
  }, [showButton]);

  if (!ready) return null;

  const cancel = () => {
    setStep({ kind: 'button' });
    setPassword('');
    setError('');
  };

  return (
    <div className="mt-6">
      <div className="mb-5 flex items-center gap-3 text-sm text-slate-500">
        <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
      </div>
      {error && <div role="alert" className="alert-error mb-4">{error}</div>}

      {step.kind === 'button' && (
        <div ref={buttonRef} aria-busy={loading} className="flex min-h-[44px] justify-center" />
      )}

      {step.kind === 'role' && (
        <div>
          <p className="mb-3 text-[15px] text-slate-700">New account for <b>{step.email}</b>. How will you use HandyMan?</p>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={loading} onClick={() => submit(step.credential, { role: 'CUSTOMER' })} className="btn-primary">Homeowner</button>
            <button type="button" disabled={loading} onClick={() => submit(step.credential, { role: 'HANDYMAN' })} className="btn-secondary">Handyman</button>
          </div>
        </div>
      )}

      {step.kind === 'password' && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit(step.credential, { password });
          }}
        >
          <p className="text-[15px] text-slate-700">You already have an account for <b>{step.email}</b>. Enter its password once to connect Google.</p>
          <IconField id="google-link-password" label="HandyMan password" type="password" autoComplete="current-password" required
            icon={<Icon name="lock" />} value={password} onChange={(e) => setPassword(e.target.value)}
            labelRight={<Link href="/auth/forgot-password" className="text-sm font-semibold text-primary-700 hover:underline">Forgot password?</Link>} />
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Connecting…' : 'Connect Google'}</button>
        </form>
      )}

      {step.kind !== 'button' && (
        <button type="button" onClick={cancel} disabled={loading} className="mt-3 w-full text-sm font-semibold text-slate-600 hover:underline">Cancel</button>
      )}
    </div>
  );
}
