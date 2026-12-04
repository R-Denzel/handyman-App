'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';

export default function Home() {
  const router = useRouter();
  const { user } = useAuthStore();

  useEffect(() => {
    if (user) {
      if (user.role === 'CUSTOMER') {
        router.push('/customer/dashboard');
      } else {
        router.push('/handyman/dashboard');
      }
    }
  }, [user, router]);

  return (
    <main className="min-h-screen overflow-hidden bg-[#fbfaf7]">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-600 text-xl font-black text-white shadow-[0_8px_24px_rgba(234,88,12,.22)]">H</div>
          <span className="text-xl font-extrabold tracking-tight">Handy</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/auth/login" className="hidden px-4 py-2.5 text-sm font-bold text-slate-700 hover:text-primary-600 sm:block">Log in</Link>
          <Link href="/auth/register" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold shadow-sm hover:border-primary-200">Join Handy</Link>
        </div>
      </nav>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 pt-10 md:px-8 lg:grid-cols-[1.08fr_.92fr] lg:pb-24 lg:pt-16">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[.16em] text-primary-700">
            <span className="h-2 w-2 rounded-full bg-primary-500" />
            Trusted local help
          </div>
          <h1 className="max-w-3xl text-5xl font-black leading-[1.02] tracking-tight text-slate-950 sm:text-6xl lg:text-[72px]">
            Fix it fast.<br />
            <span className="text-primary-600">Feel at home.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            Book skilled local professionals, stay updated, and get every home repair handled without the hassle.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/customer/create-job" className="rounded-xl bg-primary-600 px-6 py-4 text-center text-sm font-extrabold text-white shadow-[0_12px_30px_rgba(234,88,12,.24)] transition hover:-translate-y-0.5 hover:bg-primary-700">
              Request a handyman
            </Link>
            <Link href="/auth/register" className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-center text-sm font-extrabold text-slate-800 shadow-sm hover:border-slate-300">
              Join as a handyman
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-slate-600">
            <span>✓ Verified professionals</span>
            <span>✓ Live job updates</span>
            <span>✓ Secure messaging</span>
          </div>
        </div>

        <div className="relative">
          <div className="absolute -right-16 -top-10 h-48 w-48 rounded-full bg-orange-100 blur-3xl" />
          <div className="relative overflow-hidden rounded-[28px] bg-slate-900 p-4 shadow-[0_30px_80px_rgba(15,23,42,.18)]">
            <div className="rounded-[20px] bg-[#f5f3ee] p-5">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Today&apos;s job</p>
                  <p className="mt-1 font-extrabold">Kitchen tap repair</p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">On the way</span>
              </div>
              <div className="relative h-72 overflow-hidden rounded-2xl bg-[#dbe4dc]">
                <div className="absolute inset-0 opacity-50" style={{ backgroundImage: 'linear-gradient(35deg, #cbd5c7 25%, transparent 25%), linear-gradient(145deg, #cbd5c7 25%, transparent 25%)', backgroundSize: '44px 44px' }} />
                <div className="absolute left-[18%] top-[38%] h-4 w-4 rounded-full border-4 border-white bg-primary-600 shadow-lg" />
                <div className="absolute right-[28%] top-[48%] grid h-12 w-12 place-items-center rounded-full border-4 border-white bg-slate-900 text-sm font-black text-white shadow-xl">JM</div>
                <svg className="absolute left-[23%] top-[42%] h-24 w-48" viewBox="0 0 200 100" fill="none">
                  <path d="M10 82C55 70 82 40 180 28" stroke="#ea580c" strokeWidth="4" strokeLinecap="round" strokeDasharray="8 8" />
                </svg>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-full bg-teal-700 text-sm font-black text-white">JM</div>
                  <div>
                    <p className="text-sm font-extrabold">James Miller</p>
                    <p className="text-xs text-slate-500">Plumber · 4.9 ★</p>
                  </div>
                </div>
                <button className="grid h-10 w-10 place-items-center rounded-full bg-primary-50 text-primary-700">↗</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200/70 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-5 py-8 md:grid-cols-4 md:px-8">
          {[
            ['Plumbing', '💧'],
            ['Electrical', '⚡'],
            ['Carpentry', '🪚'],
            ['Painting', '🎨'],
          ].map(([name, icon]) => (
            <div key={name} className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-50">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-xl">{icon}</span>
              <span className="font-bold text-slate-800">{name}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}


