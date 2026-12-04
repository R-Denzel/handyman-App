'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import { Screen, BrandBar, Avatar, Stars, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { categoryLabel, categoryIcon, formatDate, formatMoney, isActiveStatus, shortJobId, statusLabel, statusTone } from '@/lib/jobs';

interface Job {
  id: string;
  description: string;
  category: string;
  status: string;
  basePrice: number;
  finalPrice?: number | null;
  extensionPrice?: number | null;
  createdAt: string;
  completedAt?: string | null;
  customerRating?: number | null;
  handyman?: { id: string; name: string } | null;
  customer?: { id: string; name: string } | null;
}

// "My Jobs & Bookings" screen, shared by customers and handymen.
export default function JobsList({ role }: { role: 'customer' | 'handyman' }) {
  const router = useRouter();
  const { user, authReady } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'active' | 'past'>('active');
  const expectedRole = role === 'customer' ? 'CUSTOMER' : 'HANDYMAN';

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== expectedRole) {
      router.push('/auth/login');
      return;
    }
    const load = () =>
      api.get('/jobs')
        .then((response) => { setJobs(response.data); setError(''); })
        .catch(() => setError('Could not load your jobs. Check your connection and try again.'))
        .finally(() => setLoading(false));
    load();
    const socket = getSocket();
    socket.on('job-status-changed', load);
    socket.on('job-assigned', load);
    return () => {
      socket.off('job-status-changed', load);
      socket.off('job-assigned', load);
    };
  }, [authReady, user?.id, user?.role, expectedRole, router]);

  if (loading) return <LoadingScreen />;

  // Handymen see only jobs assigned to them here; open requests are on the home screen.
  const mine = role === 'handyman' ? jobs.filter((job) => job.handyman?.id === user?.id) : jobs;
  const active = mine.filter((job) => isActiveStatus(job.status));
  const past = mine.filter((job) => !isActiveStatus(job.status));
  const shown = tab === 'active' ? active : past;
  const base = role === 'customer' ? '/customer/job' : '/handyman/job';

  const counterpart = (job: Job) => (role === 'customer' ? job.handyman?.name : job.customer?.name);
  const statusLine = (job: Job) => {
    if (job.status === 'PENDING') {
      if (role === 'customer') return job.handyman ? `Waiting for ${job.handyman.name} to accept` : 'Choose a handyman';
      return 'Waiting for your answer';
    }
    if (job.status === 'IN_PROGRESS' && job.extensionPrice && !job.finalPrice) return 'Price change awaiting approval';
    if (job.status === 'COMPLETED') return `Finished ${formatDate(job.completedAt || job.createdAt)}`;
    if (job.status === 'ACCEPTED') return role === 'customer' ? 'Handyman on the way' : 'Head to the customer';
    if (job.status === 'IN_PROGRESS') return 'Work in progress';
    return `${statusLabel(job.status)} ${formatDate(job.createdAt)}`;
  };

  return (
    <Screen nav={role}>
      <BrandBar name={user?.name} href={role === 'customer' ? '/customer/profile' : '/handyman/profile'} />
      <h1 className="mt-5 text-[32px] font-bold tracking-tight">My Jobs</h1>

      <div role="tablist" aria-label="Job filter" className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-white/70 bg-white/50 p-1 backdrop-blur">
        {([
          ['active', `Active (${active.length})`],
          ['past', `Past (${past.length})`],
        ] as const).map(([value, label]) => (
          <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
            className={`rounded-full py-2.5 text-sm font-bold transition ${tab === value ? 'bg-primary-400 text-[#261a00] shadow-amber' : 'text-slate-600 hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="alert-error mt-4">{error}</p>}

      <div className="mt-5 space-y-3">
        {shown.length === 0 ? (
          <div className="glass-card p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-white/80"><Icon name="jobs" /></span>
            <p className="mt-3 font-bold">{tab === 'active' ? 'No active jobs' : 'No past jobs yet'}</p>
            <p className="mt-1 text-sm text-slate-600">
              {role === 'customer'
                ? 'Requests you make show up here.'
                : 'Jobs you accept show up here. New requests appear on your home screen.'}
            </p>
            {role === 'customer' && tab === 'active' && (
              <Link href="/customer/create-job" className="btn-primary mt-5"><Icon name="plus" />Request a handyman</Link>
            )}
          </div>
        ) : (
          shown.map((job) => (
            <Link key={job.id} href={`${base}/${job.id}`} className="glass-card block p-4 transition hover:bg-white/60">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  {isActiveStatus(job.status) && <i className="h-2 w-2 rounded-full bg-mint-600" />}
                  {statusLine(job)}
                </p>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusTone(job.status)}`}>{statusLabel(job.status)}</span>
              </div>
              <div className="mt-2 flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/80"><Icon name={categoryIcon(job.category)} /></span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[17px] font-bold leading-snug">{job.description}</p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {categoryLabel(job.category)} · {shortJobId(job.id)} · {formatDate(job.completedAt || job.createdAt)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/70 pt-3">
                {counterpart(job) ? (
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar name={counterpart(job)} size="sm" />
                    <span className="truncate text-sm font-semibold">{counterpart(job)}</span>
                  </span>
                ) : (
                  <span className="text-sm text-slate-500">No handyman yet</span>
                )}
                <span className="flex items-center gap-2 text-sm font-semibold">
                  {job.customerRating ? <Stars value={job.customerRating} className="h-3.5 w-3.5" /> : null}
                  {formatMoney(job.finalPrice || job.basePrice)}
                </span>
              </div>
            </Link>
          ))
        )}
      </div>
    </Screen>
  );
}
