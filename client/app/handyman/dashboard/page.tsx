'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';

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
  const { user, clearAuth, authReady, updateUser } = useAuthStore();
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
      setNotice(`New request for you: ${job.category.toLowerCase().replace('_', ' ')}${job.customer?.name ? ` from ${job.customer.name}` : ''}.`);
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
        router.push(`/handyman/job/${jobId}`);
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

  const handleLogout = () => {
    clearAuth();
    router.push('/');
  };

  const myJobs = jobs.filter(job => job.handyman?.id === user?.id);
  // Requests a customer sent to this handyman, waiting for a reply.
  const incomingRequests = myJobs.filter(job => job.status === 'PENDING');
  const availableJobs = jobs.filter(job => job.status === 'PENDING' && !job.handyman);
  const visibleAvailableJobs = availableJobs.filter((job) =>
    `${job.description} ${job.category} ${job.address}`.toLowerCase().includes(search.toLowerCase())
  );
  const visibleMyJobs = myJobs.filter((job) => job.status !== 'PENDING').filter((job) =>
    `${job.description} ${job.category} ${job.customer.name}`.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <aside className="fixed inset-y-0 left-0 hidden w-[238px] flex-col border-r border-slate-200 bg-white px-5 py-6 md:flex">
        <Link href="/" className="flex items-center gap-3 px-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-600 text-lg font-black text-white">H</div>
          <span className="text-xl font-black tracking-tight">Handy</span>
        </Link>
        <nav className="mt-10 space-y-1">
          {[
            ['Overview', '⌂', '/handyman/dashboard'],
            ['Available jobs', '▣', '#available-jobs'],
            ['My jobs', '▤', '#my-jobs'],
            ['Profile', '◉', '/handyman/profile'],
          ].map(([label, icon, href]) => (
            <Link key={label} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold ${label === 'Overview' ? 'bg-orange-50 text-primary-700' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`}>
              <span className="w-5 text-center">{icon}</span>{label}
            </Link>
          ))}
        </nav>
        <button onClick={handleLogout} className="mt-auto flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-slate-500 hover:bg-red-50 hover:text-red-600">
          <span className="w-5 text-center">↪</span>Log out
        </button>
      </aside>

      <div className="md:pl-[238px]">
        <header className="flex h-[76px] items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Handyman workspace</p>
            <h1 className="mt-1 text-lg font-black">Overview</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={toggleAvailability}
              disabled={availabilityLoading}
              aria-pressed={Boolean(user?.isAvailable)}
              className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-60"
            >
              <span className={`h-2 w-2 rounded-full ${user?.isAvailable ? 'bg-teal-500' : 'bg-slate-400'}`} />
              {availabilityLoading ? 'Saving…' : user?.isAvailable ? 'Available' : 'Unavailable'}
            </button>
            <div className="grid h-10 w-10 place-items-center rounded-full bg-slate-900 text-sm font-black text-white">{user?.name?.charAt(0) || 'H'}</div>
            <button onClick={handleLogout} className="text-sm font-bold text-slate-500 hover:text-red-600 md:hidden">Log out</button>
          </div>
        </header>

        <div className="mx-auto max-w-[1180px] px-5 py-8 md:px-8">
          {actionError && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{actionError}</p>}
          {(!user?.serviceCategories?.length || user.latitude == null || user.longitude == null) && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4">
              <div><p className="font-extrabold text-slate-900">Finish your professional profile</p><p className="mt-1 text-sm text-slate-600">
                {!user?.serviceCategories?.length
                  ? 'Add the services you offer. Until then you won\'t see any job requests.'
                  : 'Add your location. Until then customers can\'t find you on the map or send you requests.'}
              </p></div>
              <Link href="/handyman/profile" className="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-bold text-white">Complete profile</Link>
            </div>
          )}
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-slate-500">Welcome back</p>
              <h2 className="mt-1 text-3xl font-black tracking-tight">{user?.name || 'Professional'}</h2>
            </div>
          </div>

          {notice && (
            <div role="status" className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-bold text-teal-800">
              {notice}
              <button onClick={() => setNotice('')} aria-label="Dismiss" className="text-teal-600 hover:text-teal-900">✕</button>
            </div>
          )}

          {incomingRequests.length > 0 && (
            <section className="mt-6 rounded-2xl border-2 border-primary-200 bg-white p-5" aria-labelledby="incoming-requests">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-primary-500" />
                <h3 id="incoming-requests" className="text-lg font-black">
                  {incomingRequests.length === 1 ? 'A customer requested you' : `${incomingRequests.length} customers requested you`}
                </h3>
              </div>
              <p className="mt-1 text-sm text-slate-500">Accept to start chatting and arrange the work, or decline so they can choose someone else.</p>
              <div className="mt-4 space-y-3">
                {incomingRequests.map((job) => (
                  <div key={job.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-primary-700">{job.category.replace('_', ' ')}</span>
                        <h4 className="mt-2 font-extrabold">{job.description}</h4>
                        <p className="mt-1 text-sm text-slate-500">
                          {job.customer.name}{job.distance !== undefined && job.distance !== null ? ` · ${job.distance.toFixed(1)} km away` : ''} · from ${job.basePrice}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          onClick={() => respondToRequest(job.id, 'reject')}
                          disabled={respondingTo === job.id}
                          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                        >
                          Decline
                        </button>
                        <button
                          onClick={() => respondToRequest(job.id, 'accept')}
                          disabled={respondingTo === job.id}
                          className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-60"
                        >
                          {respondingTo === job.id ? 'Saving…' : 'Accept'}
                        </button>
                      </div>
                    </div>
                    <Link href={`/handyman/job/${job.id}`} className="mt-3 inline-block text-sm font-bold text-primary-700 hover:underline">View details</Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {[
              ['Available jobs', availableJobs.length, 'bg-orange-50 text-primary-700'],
              ['Active jobs', myJobs.filter(j => ['ACCEPTED', 'IN_PROGRESS'].includes(j.status)).length, 'bg-blue-50 text-blue-700'],
              ['Completed', myJobs.filter(j => j.status === 'COMPLETED').length, 'bg-teal-50 text-teal-700'],
            ].map(([label, value, styles]) => (
              <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className={`grid h-10 w-10 place-items-center rounded-xl ${styles}`}>▥</div>
                <p className="mt-5 text-3xl font-black">{value}</p>
                <p className="mt-1 text-sm font-bold text-slate-500">{label}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex justify-end">
            <input
              type="search"
              aria-label="Search jobs"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search jobs"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-primary-500 focus:outline-none sm:w-72"
            />
          </div>
          <div className="mt-4 grid gap-6 pb-20 lg:grid-cols-2 md:pb-0">
            <section id="available-jobs">
              <h3 className="mb-4 text-lg font-black">Available near you</h3>
              {visibleAvailableJobs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No available jobs right now</div>
              ) : (
                <div className="space-y-3">
                  {visibleAvailableJobs.map(job => (
                    <div key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-primary-700">{job.category.replace('_', ' ')}</span>
                          <h4 className="mt-3 font-extrabold">{job.description}</h4>
                          <p className="mt-1 text-sm text-slate-500">{job.distance !== undefined && job.distance !== null ? `${job.distance.toFixed(1)} km away · ` : ''}{job.address || 'Address provided after acceptance'}</p>
                        </div>
                        <p className="text-lg font-black">${job.basePrice}</p>
                      </div>
                      <Link href={`/handyman/job/${job.id}`} className="mt-4 block rounded-lg border border-slate-200 py-2.5 text-center text-sm font-extrabold hover:border-primary-200 hover:text-primary-700">View details</Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section id="my-jobs">
              <h3 className="mb-4 text-lg font-black">My active work</h3>
              {visibleMyJobs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No jobs assigned yet</div>
              ) : (
                <div className="space-y-3">
                  {visibleMyJobs.map(job => (
                    <div key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{job.status.replace('_', ' ')}</span>
                          <h4 className="mt-3 font-extrabold">{job.description}</h4>
                          <p className="mt-1 text-sm text-slate-500">Customer: {job.customer.name}</p>
                        </div>
                        <p className="text-lg font-black">${job.finalPrice || job.basePrice}</p>
                      </div>
                      <Link href={`/handyman/job/${job.id}`} className="mt-4 block rounded-lg bg-slate-950 py-2.5 text-center text-sm font-extrabold text-white">Open job</Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-slate-200 bg-white/95 p-2 backdrop-blur md:hidden">
        <Link href="/handyman/dashboard" className="rounded-lg py-2 text-center text-xs font-bold text-primary-700">⌂<span className="block">Overview</span></Link>
        <Link href="#available-jobs" className="rounded-lg py-2 text-center text-xs font-bold text-slate-600">▣<span className="block">Available</span></Link>
        <Link href="/handyman/profile" className="rounded-lg py-2 text-center text-xs font-bold text-slate-600">◉<span className="block">Profile</span></Link>
      </nav>
    </main>
  );
}
