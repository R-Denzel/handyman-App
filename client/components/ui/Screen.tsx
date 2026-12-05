'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './Icon';
import { initials } from '@/lib/jobs';

// Full-page backdrop with a phone-width column, as in the Stitch mobile designs.
export function Screen({
  children,
  nav,
  wide = false,
  className = '',
}: {
  children: React.ReactNode;
  nav?: 'customer' | 'handyman';
  wide?: boolean;
  className?: string;
}) {
  return (
    <main className="hm-backdrop min-h-screen text-ink">
      <div className={`mx-auto min-h-screen px-5 pt-4 ${wide ? 'max-w-md md:max-w-3xl' : 'max-w-md md:max-w-xl'} ${nav ? 'pb-32' : 'pb-10'} ${className}`}>
        {children}
      </div>
      {nav && <BottomNav role={nav} />}
    </main>
  );
}

export function TopBar({
  title,
  back,
  right,
  subtitle,
}: {
  title?: React.ReactNode;
  back?: string | true;
  right?: React.ReactNode;
  subtitle?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="flex items-center justify-between gap-3 pb-3 pt-1">
      {back ? (
        <button
          type="button"
          aria-label="Back"
          onClick={() => (back === true ? router.back() : router.push(back))}
          className="glass-circle"
        >
          <Icon name="back" />
        </button>
      ) : (
        <span className="w-11" />
      )}
      <div className="min-w-0 flex-1 text-center">
        {title && <h1 className="truncate text-lg font-bold tracking-tight">{title}</h1>}
        {subtitle && <p className="truncate text-xs text-slate-600">{subtitle}</p>}
      </div>
      {right || <span className="w-11" />}
    </header>
  );
}

export function BrandBar({ name, right, href }: { name?: string; right?: React.ReactNode; href: string }) {
  return (
    <header className="flex items-center justify-between gap-3 pb-2 pt-1">
      <Link href={href} className="flex items-center gap-2.5">
        <span className="grid h-10 w-10 place-items-center rounded-full border-2 border-white/80 bg-ink text-sm font-bold text-primary-400">
          {name ? initials(name) : 'H'}
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="HandyMan" className="h-8 w-auto" />
      </Link>
      {right}
    </header>
  );
}

export function BrandMark({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3.5 py-1.5 backdrop-blur ${dark ? 'bg-ink/80' : 'border border-white/70 bg-white/80'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dark ? '/logo-light.png' : '/logo.png'} alt="HandyMan" className="h-8 w-auto" />
    </span>
  );
}

const NAV = {
  customer: [
    { href: '/customer/dashboard', label: 'Home', icon: 'home' },
    { href: '/customer/jobs', label: 'My jobs', icon: 'jobs' },
    { href: '/customer/create-job', label: 'Request', icon: 'plus' },
    { href: '/customer/profile', label: 'Profile', icon: 'user' },
  ],
  handyman: [
    { href: '/handyman/dashboard', label: 'Home', icon: 'home' },
    { href: '/handyman/jobs', label: 'My jobs', icon: 'jobs' },
    { href: '/handyman/profile', label: 'Profile', icon: 'user' },
  ],
};

export function BottomNav({ role }: { role: 'customer' | 'handyman' }) {
  const pathname = usePathname();
  const items = NAV[role];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-md items-center justify-around rounded-full border border-white/70 bg-[#fdf6e3]/85 px-3 py-2.5 shadow-[0_12px_40px_rgba(18,28,42,.12)] backdrop-blur-xl">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== '/customer/dashboard' && item.href !== '/handyman/dashboard' && pathname?.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${active ? 'text-[#261a00]' : 'text-slate-500 hover:text-ink'}`}
            >
              <span className={`grid h-10 w-10 place-items-center rounded-full transition ${active ? 'bg-primary-400 shadow-amber' : ''}`}>
                <Icon name={item.icon} className="h-[22px] w-[22px]" />
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Avatar({ name, size = 'md', ring = false }: { name?: string | null; size?: 'sm' | 'md' | 'lg'; ring?: boolean }) {
  const sizes = { sm: 'h-10 w-10 text-sm', md: 'h-14 w-14 text-lg', lg: 'h-20 w-20 text-2xl' };
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-mint-600 to-ink font-bold text-white ${sizes[size]} ${ring ? 'border-2 border-white/80' : ''}`}>
      {initials(name)}
    </span>
  );
}

export function Stars({ value, className = 'h-4 w-4' }: { value: number; className?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon key={star} name="star" filled={star <= value} className={`${className} ${star <= value ? 'text-primary-400' : 'text-slate-300'}`} />
      ))}
    </span>
  );
}

export function LoadingScreen() {
  return (
    <main className="hm-backdrop grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-3 text-sm font-semibold text-slate-600">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/70 border-t-primary-400" />
        Loading…
      </div>
    </main>
  );
}
