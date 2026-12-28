'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore, type User } from '@/lib/store';
import { appPlatform } from '@/lib/platform';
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

/**
 * "Continue with Google", shown only when the server has a Google client ID.
 * New people pick a role first (unless the page already knows it); an existing
 * password account asks for its password once before it is connected.
 *
 * Google blocks its web button inside app web views, so the Android app draws its
 * own button and opens Android's account picker. The iPhone app has no Google
 * button: Apple only allows it next to Sign in with Apple, which we don't have yet.
 */
export default function GoogleSignIn({ role }: { role?: Role }) {
  const router = useRouter();
  const { setAuth } = useAuthStore();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [native, setNative] = useState(false);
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
    const platform = appPlatform();
    if (platform === 'ios') return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get('/auth/google');
        if (!data.clientId || cancelled) return;
        if (platform === 'android') {
          const { GoogleSignIn: plugin } = await import('@capawesome/capacitor-google-sign-in');
          // Android also takes the web client ID; Google issues the token for it.
          await plugin.initialize({ clientId: data.clientId });
          if (cancelled) return;
          setNative(true);
          setReady(true);
          return;
        }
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

  const signInOnAndroid = async () => {
    setError('');
    setLoading(true);
    try {
      const { GoogleSignIn: plugin } = await import('@capawesome/capacitor-google-sign-in');
      const { idToken } = await plugin.signIn();
      await submit(idToken, { role });
    } catch (err: any) {
      if (err.code === 'NO_CREDENTIAL_AVAILABLE') {
        setError('Add a Google account in your phone settings, then try again.');
      } else if (err.code !== 'SIGN_IN_CANCELED') {
        setError('Google sign-in did not work on this phone. You can use your email and password instead.');
      }
    } finally {
      setLoading(false);
    }
  };

  const showButton = ready && !native && step.kind === 'button';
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

      {step.kind === 'button' && native && (
        <button type="button" onClick={signInOnAndroid} disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-3 rounded-full border border-[#747775] bg-white text-sm font-medium text-[#1f1f1f] disabled:opacity-60">
          <GoogleLogo />
          {loading ? 'Signing in…' : 'Continue with Google'}
        </button>
      )}

      {step.kind === 'button' && !native && (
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

// Google's logo in its required colours (Sign in with Google branding guidelines).
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
