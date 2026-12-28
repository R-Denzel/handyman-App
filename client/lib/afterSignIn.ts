import type { User } from '@/lib/store';

// Pages that may ask for sign-in and then want the person back (?next=...).
const RETURN_TO = ['/settings', '/delete-account'];

/** Where to go after signing in. */
export function afterSignIn(user: User, fallback?: string) {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && RETURN_TO.includes(next)) return next;
  return fallback ?? (user.role === 'CUSTOMER' ? '/customer/dashboard' : '/handyman/dashboard');
}
