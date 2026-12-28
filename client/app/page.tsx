'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import { BrandMark } from '@/components/ui/Screen';
import { LegalLinks } from '@/components/legal/LegalPage';
import Icon from '@/components/ui/Icon';
import { CATEGORIES } from '@/lib/jobs';

const STEPS = [
  { icon: 'chat', title: 'Describe the job', text: 'Type or say what needs fixing.' },
  { icon: 'pin', title: 'Pick a pro nearby', text: 'See who is available around you.' },
  { icon: 'checkCircle', title: 'Follow it to done', text: 'Chat, track progress, then review.' },
];

export default function Home() {
  const router = useRouter();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user) {
      router.push(user.role === 'CUSTOMER' ? '/customer/dashboard' : '/handyman/dashboard');
    }
  }, [user, router]);

  return (
    <main className="hm-backdrop min-h-screen text-ink">
      <div className="mx-auto max-w-md px-5 pb-12 pt-5 md:max-w-xl">
        <nav className="flex items-center justify-between">
          <BrandMark />
          <Link href="/auth/login" className="rounded-full border border-white/70 bg-white/60 px-4 py-2 text-sm font-bold backdrop-blur hover:bg-white">Sign in</Link>
        </nav>

        <section className="pt-12">
          <p className="eyebrow text-mint-700">Home services</p>
          <h1 className="mt-2 text-[40px] font-bold leading-[1.05] tracking-tight">
            Welcome Home,<br />Enjoy Services
          </h1>
          <p className="mt-4 text-[17px] leading-7 text-slate-700">
            Request a local professional for repairs around your home, and follow the job from request to review.
          </p>
          <div className="mt-7 flex flex-col gap-3">
            <Link href="/auth/register" className="btn-primary w-full">
              Get started <Icon name="arrowRight" />
            </Link>
            <Link href="/auth/register?role=handyman" className="btn-secondary w-full">Join as a handyman</Link>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-bold">Category</h2>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {CATEGORIES.slice(0, 6).map((category) => (
              <div key={category.value} className="glass-card flex flex-col items-center gap-2 p-3 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-primary-400/90 text-[#261a00]"><Icon name={category.icon} /></span>
                <span className="text-xs font-semibold">{category.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-card mt-6 space-y-4 p-5">
          <h2 className="text-lg font-bold">How it works</h2>
          {STEPS.map((step) => (
            <div key={step.title} className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-mint-200 text-mint-700"><Icon name={step.icon} /></span>
              <div>
                <p className="font-bold">{step.title}</p>
                <p className="text-sm text-slate-600">{step.text}</p>
              </div>
            </div>
          ))}
        </section>

        <footer className="mt-8"><LegalLinks /></footer>
      </div>
    </main>
  );
}
