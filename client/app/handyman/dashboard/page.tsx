'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import { Screen, BrandBar, Avatar, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { categoryLabel, categoryIcon, formatMoney, shortJobId, statusLabel } from '@/lib/jobs';

interface Job {
  id: string;
  description: string;
  category: string;
  status: string;
  basePrice: number;
  extensionPrice?: number;
  finalPrice?: number;
  latitude: number;
  longitude: number;
  address: string;
  distance?: number | null;
  handyman?: {
    id: string;
    name: string;
  };
  customer: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
}

export default function HandymanDashboard() {
  const router = useRouter();
  const { user, authReady, updateUser } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [respondingTo, setRespondingTo] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'HANDYMAN') {
      router.push('/auth/login');
      return;
    }

    fetchJobs();
  }, [authReady, user, router]);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs');
      setJobs(response.data);
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady || user?.role !== 'HANDYMAN') return;

    const socket = getSocket();
    const refreshJobs = () => {
      api.get('/jobs')
        .then((response) => setJobs(response.data))
        .catch((error) => console.error('Failed to refresh jobs:', error));
    };
    const handleAssigned = (job: Job) => {
      setNotice(`New request for you: ${categoryLabel(job.category).toLowerCase()}${job.customer?.name ? ` from ${job.customer.name}` : ''}.`);
      refreshJobs();
    };
    socket.on('job-assigned', handleAssigned);
    socket.on('job-available', refreshJobs);
    socket.on('job-status-changed', refreshJobs);
    return () => {
      socket.off('job-assigned', handleAssigned);
      socket.off('job-available', refreshJobs);
      socket.off('job-status-changed', refreshJobs);
    };
  }, [authReady, user?.role]);

  const toggleAvailability = async () => {
    if (!user || availabilityLoading) return;
    setAvailabilityLoading(true);
    setActionError('');
    try {
      const response = await api.put(`/handymen/${user.id}`, {
        bio: user.bio || '',
        serviceCategories: user.serviceCategories || [],
        isAvailable: !user.isAvailable,
        latitude: user.latitude,
        longitude: user.longitude,
        address: user.address || '',
      });
      updateUser(response.data);
      const jobsResponse = await api.get('/jobs');
      setJobs(jobsResponse.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not update your availability.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const respondToRequest = async (jobId: string, decision: 'accept' | 'reject') => {
    if (decision === 'reject' && !confirm('Decline this request? The customer can then choose someone else.')) return;
    setRespondingTo(jobId);
    setActionError('');
    try {
      await api.post(`/jobs/${jobId}/${decision}`);
      if (decision === 'accept') {
        router.push(`/handyman/job?id=${jobId}`);
        return;
      }
      const response = await api.get('/jobs');
      setJobs(response.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not respond to this request.');
    } finally {
      setRespondingTo(null);
    }
  };

  const myJobs = jobs.filter(job => job.handyman?.id === user?.id);
  // Requests a customer sent to this handyman, waiting for a reply.
  const incomingRequests = myJobs.filter(job => job.status === 'PENDING');
  const availableJobs = jobs.filter(job => job.status === 'PENDING' && !job.handyman);
  const visibleAvailableJobs = availableJobs.filter((job) =>
    `${job.description} ${job.category} ${job.address}`.toLowerCase().includes(search.toLowerCase())
  );
  const activeWork = myJobs.filter((job) => ['ACCEPTED', 'IN_PROGRESS'].includes(job.status));
  const completedCount = myJobs.filter((job) => job.status === 'COMPLETED').length;
  const firstName = user?.name?.split(' ')[0];
  const distanceText = (job: Job) => (job.distance !== undefined && job.distance !== null ? `${job.distance.toFixed(1)} km away` : '');

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Screen nav="handyman">
      <BrandBar
        name={user?.name}
        href="/handyman/profile"
        right={
          <button
            onClick={toggleAvailability}
            disabled={availabilityLoading}
            aria-pressed={Boolean(user?.isAvailable)}
            className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold backdrop-blur transition disabled:opacity-60 ${user?.isAvailable ? 'border-mint-200 bg-mint-200/80 text-mint-700' : 'border-white/70 bg-white/60 text-slate-600'}`}
          >
            <span className={`relative h-5 w-9 rounded-full transition ${user?.isAvailable ? 'bg-mint-600' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${user?.isAvailable ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
            {availabilityLoading ? 'Saving…' : user?.isAvailable ? 'Available' : 'Offline'}
          </button>
        }
      />

      <h1 className="mt-6 text-[32px] font-bold leading-[1.1] tracking-tight">
        Hello{firstName ? `, ${firstName}` : ''},<br />Ready for work?
      </h1>

      {actionError && <p role="alert" className="alert-error mt-4">{actionError}</p>}

      {(!user?.serviceCategories?.length || user.latitude == null || user.longitude == null) && (
        <Link href="/handyman/profile" className="glass-card mt-4 flex items-center gap-3 border-primary-300 bg-primary-50/70 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-400 text-[#261a00]"><Icon name="info" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Finish your profile</p>
            <p className="text-sm text-slate-700">
              {!user?.serviceCategories?.length
                ? 'Add the services you offer. Until then you won\'t see any job requests.'
                : 'Add your location. Until then customers can\'t find you on the map or send you requests.'}
            </p>
          </div>
          <Icon name="forward" className="h-5 w-5 text-slate-600" />
        </Link>
      )}

      {notice && (
        <div role="status" className="alert-success mt-4 flex items-center justify-between gap-3">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss" className="shrink-0"><Icon name="close" className="h-4 w-4" /></button>
        </div>
      )}

      {incomingRequests.length > 0 && (
        <section className="mt-5" aria-labelledby="incoming-requests">
          <h2 id="incoming-requests" className="flex items-center gap-2 text-xl font-bold">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-500 opacity-70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary-500" /></span>
            {incomingRequests.length === 1 ? 'A customer requested you' : `${incomingRequests.length} customers requested you`}
          </h2>
          <p className="mt-1 text-sm text-slate-600">Accept to chat and arrange the work, or decline so they can choose someone else.</p>
          <div className="mt-3 space-y-3">
            {incomingRequests.map((job) => (
              <div key={job.id} className="glass-card border-primary-300/80 bg-white/70 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-400 text-[#261a00]"><Icon name={categoryIcon(job.category)} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-600">{categoryLabel(job.category)} · {shortJobId(job.id)}</p>
                    <p className="line-clamp-2 font-bold">{job.description}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {job.customer.name}{distanceText(job) ? ` · ${distanceText(job)}` : ''} · from {formatMoney(job.basePrice)}
                    </p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-[auto_1fr_1fr] gap-2">
                  <Link href={`/handyman/job?id=${job.id}`} aria-label="View details" className="glass-circle"><Icon name="info" /></Link>
                  <button onClick={() => respondToRequest(job.id, 'reject')} disabled={respondingTo === job.id} className="btn-secondary py-2.5">Decline</button>
                  <button onClick={() => respondToRequest(job.id, 'accept')} disabled={respondingTo === job.id} className="btn-primary py-2.5">
                    {respondingTo === job.id ? 'Saving…' : 'Accept'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        {[
          [availableJobs.length, 'Open nearby', 'briefcase'],
          [activeWork.length, 'Active jobs', 'wrench'],
          [completedCount, 'Completed', 'checkCircle'],
        ].map(([value, label, icon]) => (
          <div key={String(label)} className="glass-card px-2 py-3">
            <Icon name={String(icon)} className="mx-auto h-5 w-5 text-slate-600" />
            <p className="mt-1 text-2xl font-bold">{value}</p>
            <p className="text-[11px] text-slate-600">{label}</p>
          </div>
        ))}
      </div>

      {activeWork.length > 0 && (
        <section className="mt-6">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-bold">Your active work</h2>
            <Link href="/handyman/jobs" className="text-sm font-semibold text-primary-700">See all</Link>
          </div>
          <div className="mt-3 space-y-3">
            {activeWork.slice(0, 2).map((job) => (
              <Link key={job.id} href={`/handyman/job?id=${job.id}`} className="glass-card flex items-center gap-3 p-4 transition hover:bg-white/60">
                <Avatar name={job.customer.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-mint-700"><i className="h-2 w-2 rounded-full bg-mint-600" />{statusLabel(job.status)}</p>
                  <p className="truncate font-bold">{job.description}</p>
                  <p className="text-sm text-slate-600">{job.customer.name} · {formatMoney(job.finalPrice || job.basePrice)}</p>
                </div>
                <Icon name="forward" className="h-5 w-5 text-slate-500" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section id="available-jobs" className="mt-6">
        <h2 className="text-xl font-bold">Jobs near you</h2>
        <div className="mt-3 flex items-center gap-2 rounded-full border border-white/80 bg-white/70 py-1.5 pl-4 pr-1.5 backdrop-blur">
          <Icon name="search" className="h-5 w-5 text-slate-500" />
          <label htmlFor="job-search" className="sr-only">Search jobs</label>
          <input id="job-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search open jobs"
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] placeholder:text-slate-500 focus:outline-none" />
        </div>
        <div className="mt-3 space-y-3">
          {visibleAvailableJobs.length === 0 ? (
            <div className="glass-card p-6 text-center text-sm text-slate-600">
              {user?.isAvailable ? 'No open jobs near you right now. New ones appear here automatically.' : 'You\'re offline. Switch to Available to see open jobs near you.'}
            </div>
          ) : (
            visibleAvailableJobs.map((job) => (
              <Link key={job.id} href={`/handyman/job?id=${job.id}`} className="glass-card block p-4 transition hover:bg-white/60">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/80"><Icon name={categoryIcon(job.category)} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-600">{categoryLabel(job.category)}{distanceText(job) ? ` · ${distanceText(job)}` : ''}</p>
                    <p className="line-clamp-2 font-bold">{job.description}</p>
                    <p className="mt-0.5 truncate text-sm text-slate-600">{job.address || 'Address shared after you accept'}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-400 px-3 py-1 text-sm font-bold text-[#261a00]">{formatMoney(job.basePrice)}</span>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </Screen>
  );
}
