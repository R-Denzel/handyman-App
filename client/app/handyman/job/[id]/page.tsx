'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import Map from '@/components/Map';
import Chat from '@/components/Chat';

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
  customer: {
    id: string;
    name: string;
    phone?: string;
  };
  handyman?: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  customerRating?: number | null;
  customerReview?: string | null;
  tripSharingExpiresAt?: string | null;
}

export default function HandymanJobDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, authReady } = useAuthStore();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [extensionPrice, setExtensionPrice] = useState('');
  const locationInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [sharingError, setSharingError] = useState('');

  const jobId = params.id as string;

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'HANDYMAN') {
      router.push('/auth/login');
      return;
    }

    fetchJob();

    // Setup socket connection
    const socket = getSocket();
    const joinJob = () => socket.emit('join-job', jobId);
    const handleJobStatus = (data: Job) => {
      if (data.id !== jobId) return;
      setJob((previous) => {
        if (previous?.extensionPrice && !data.extensionPrice && !data.finalPrice && data.status === 'IN_PROGRESS') {
          setActionSuccess('');
          setActionError('The customer declined the additional amount. You can propose a different one or complete the job at the base price.');
        }
        return data;
      });
    };
    socket.on('connect', joinJob);
    socket.on('job-status-changed', handleJobStatus);
    if (socket.connected) joinJob();

    return () => {
      socket.off('connect', joinJob);
      socket.off('job-status-changed', handleJobStatus);
      socket.emit('leave-job', jobId);
    };
  }, [authReady, jobId, user?.id, user?.role, router]);

  const sharingExpiresAt = job?.tripSharingExpiresAt ? new Date(job.tripSharingExpiresAt).getTime() : 0;
  const sharingActive = job?.status === 'ACCEPTED' && sharingExpiresAt > now;

  // Re-render when the sharing window ends so the interval below stops.
  useEffect(() => {
    if (!sharingActive) return;
    const timer = setTimeout(() => setNow(Date.now()), sharingExpiresAt - Date.now() + 500);
    return () => clearTimeout(timer);
  }, [sharingActive, sharingExpiresAt]);

  // Send the position only while the handyman has chosen to share the trip.
  useEffect(() => {
    if (
      job?.handyman?.id !== user?.id ||
      !job ||
      !sharingActive ||
      !navigator.geolocation
    ) {
      if (locationInterval.current) {
        clearInterval(locationInterval.current);
        locationInterval.current = null;
      }
      return;
    }

    const updateLocation = () => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            await api.post(`/location/job/${jobId}/update`, {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            });
          } catch (error) {
            console.error('Failed to update location:', error);
          }
        },
        () => setSharingError('Your device didn\'t share its location. Allow location access for this site to share your trip.'),
        { enableHighAccuracy: true, maximumAge: 5000 }
      );
    };

    updateLocation();
    locationInterval.current = setInterval(updateLocation, 10000);
    return () => {
      if (locationInterval.current) {
        clearInterval(locationInterval.current);
        locationInterval.current = null;
      }
    };
  }, [job?.id, job?.handyman?.id, sharingActive, jobId, user?.id]);

  const setTripSharing = async (share: boolean) => {
    setActionLoading(true);
    setActionError('');
    setSharingError('');
    try {
      const response = await api.post(`/location/job/${jobId}/share/${share ? 'start' : 'stop'}`);
      setNow(Date.now());
      setJob(response.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not change trip sharing.');
    } finally {
      setActionLoading(false);
    }
  };

  const fetchJob = async () => {
    try {
      const response = await api.get(`/jobs/${jobId}`);
      setJob(response.data);
    } catch (error) {
      console.error('Failed to fetch job:', error);
    } finally {
      setLoading(false);
    }
  };

  const acceptJob = async () => {
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      const response = await api.post(`/jobs/${jobId}/accept`);
      setJob(response.data);
      setActionSuccess('Job accepted. You can share your trip with the customer while you travel.');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Failed to accept job');
    } finally {
      setActionLoading(false);
    }
  };

  const rejectJob = async () => {
    if (!confirm('Are you sure you want to reject this job?')) return;

    setActionLoading(true);
    setActionError('');
    try {
      await api.post(`/jobs/${jobId}/reject`);
      router.push('/handyman/dashboard');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Failed to reject job');
    } finally {
      setActionLoading(false);
    }
  };

  const startJob = async () => {
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/start`);
      setJob(response.data);
      setActionSuccess('Job started.');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Failed to start job');
    } finally {
      setActionLoading(false);
    }
  };

  const completeJob = async () => {
    if (!confirm('Mark this job as completed?')) return;

    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/complete`);
      setJob(response.data);
      setActionSuccess('Job marked as complete.');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Failed to complete job');
    } finally {
      setActionLoading(false);
    }
  };

  const requestExtension = async () => {
    const price = parseFloat(extensionPrice);
    if (isNaN(price) || price <= 0) {
      setActionError('Enter a valid extension amount greater than zero.');
      return;
    }

    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/request-extension`, { extensionPrice: price });
      setJob(response.data);
      setExtensionPrice('');
      setActionSuccess('Price extension sent to the customer for approval.');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Failed to request extension');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!job) {
    return <div className="min-h-screen flex items-center justify-center">Job not found</div>;
  }

  const isMyJob = job.handyman?.id === user?.id;

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 md:px-8">
          <button
            onClick={() => router.push('/handyman/dashboard')}
            className="text-sm font-bold text-slate-600 hover:text-primary-700"
          >
            ← Back to Dashboard
          </button>
          <span className="font-black">Handy <span className="text-primary-600">/</span> Job #{job.id.slice(-6).toUpperCase()}</span>
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-700">{job.status.replace('_', ' ')}</span>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-5 py-8 md:px-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Service request</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">{job.category.replace('_', ' ')} job</h1>
        </div>
        {actionError && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{actionError}</p>}
        {actionSuccess && <p role="status" className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-bold text-teal-800">{actionSuccess}</p>}
        <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
              <h2 className="text-xl font-black">Job details</h2>
              <div className="space-y-2">
                <p className="mt-4 leading-7 text-slate-700">{job.description}</p>
                <p className="text-sm text-slate-500">Base estimate <strong className="text-slate-900">${job.basePrice}</strong></p>
                {job.extensionPrice && (
                  <p className="text-sm text-slate-500">Additional work <strong className="text-slate-900">${job.extensionPrice}</strong></p>
                )}
                {job.finalPrice && (
                  <p className="text-sm text-slate-500">Final price <strong className="text-slate-900">${job.finalPrice}</strong></p>
                )}
                <div className="mt-4">
                  <p className="font-bold">{job.customer.name}</p>
                  {job.customer.phone && (
                    <a href={`tel:${job.customer.phone}`} className="mt-1 inline-block text-sm font-bold text-primary-700 hover:underline">
                      Call customer · {job.customer.phone}
                    </a>
                  )}
                </div>
                <p className="text-sm text-slate-500">{job.address || `${job.latitude}, ${job.longitude}`}</p>
              </div>

              <div className="mt-6 space-y-2">
                {job.status === 'PENDING' && (!job.handyman || isMyJob) && (
                  <>
                    <button onClick={acceptJob} disabled={actionLoading} className="w-full rounded-xl bg-primary-600 px-6 py-3 font-bold text-white hover:bg-primary-700 disabled:opacity-60">
                      {actionLoading ? 'Accepting…' : job.handyman ? 'Accept assigned request' : 'Accept job'}
                    </button>
                    {isMyJob && (
                      <button onClick={rejectJob} disabled={actionLoading} className="w-full rounded-xl border border-slate-200 px-6 py-3 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60">
                        Decline request
                      </button>
                    )}
                  </>
                )}

                {job.status === 'ACCEPTED' && isMyJob && (
                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">Share your trip</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {sharingActive
                            ? `The customer can see your location until ${new Date(sharingExpiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, or until you start the job.`
                            : 'Optional. Lets the customer see you on the way. It stops when you start the job, after 2 hours, or when you turn it off.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTripSharing(!sharingActive)}
                        disabled={actionLoading}
                        aria-pressed={sharingActive}
                        className={`rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-60 ${sharingActive ? 'border border-slate-300 bg-white text-slate-700' : 'bg-slate-900 text-white'}`}
                      >
                        {sharingActive ? 'Stop sharing' : 'Start sharing'}
                      </button>
                    </div>
                    {sharingActive && <p className="mt-2 flex items-center gap-2 text-xs font-bold text-teal-700"><i className="h-2 w-2 animate-pulse rounded-full bg-teal-500" />Sharing your location</p>}
                    {sharingError && <p role="alert" className="mt-2 text-xs font-semibold text-amber-700">{sharingError}</p>}
                  </div>
                )}

                {job.status === 'ACCEPTED' && isMyJob && (
                  <button onClick={startJob} disabled={actionLoading} className="w-full rounded-xl bg-primary-600 px-6 py-3 font-bold text-white hover:bg-primary-700 disabled:opacity-60">
                    {actionLoading ? 'Starting…' : 'Start job'}
                  </button>
                )}

                {job.status === 'IN_PROGRESS' && isMyJob && (
                  <>
                    {!job.extensionPrice && (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <label className="block text-sm font-medium mb-2">Request Price Extension</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={extensionPrice}
                          onChange={(e) => setExtensionPrice(e.target.value)}
                          placeholder="Additional amount"
                          className="flex-1 rounded-lg border border-slate-200 px-4 py-2.5 focus:border-primary-500 focus:outline-none"
                        />
                        <button
                          onClick={requestExtension}
                          disabled={actionLoading}
                          className="rounded-lg bg-slate-900 px-4 py-2.5 font-bold text-white disabled:opacity-60"
                        >
                          {actionLoading ? 'Sending…' : 'Request'}
                        </button>
                      </div>
                    </div>
                    )}
                    <button
                      onClick={completeJob}
                      disabled={actionLoading || Boolean(job.extensionPrice && !job.finalPrice)}
                      className="mt-4 w-full rounded-xl bg-teal-700 px-6 py-3 font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {job.extensionPrice && !job.finalPrice ? 'Waiting for price approval' : actionLoading ? 'Completing…' : 'Complete job'}
                    </button>
                  </>
                )}
              </div>
            </section>

            {job.status === 'COMPLETED' && isMyJob && job.customerRating && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
                <h2 className="text-xl font-black">Customer review</h2>
                <p className="mt-2 text-lg text-amber-500" aria-label={`${job.customerRating} out of 5 stars`}>
                  {'★'.repeat(job.customerRating)}<span className="text-slate-300">{'★'.repeat(5 - job.customerRating)}</span>
                </p>
                {job.customerReview && <p className="mt-1 text-sm text-slate-600">{job.customerReview}</p>}
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
              <h2 className="mb-4 text-xl font-black">Job location</h2>
              <Map
                center={{ lat: job.latitude, lng: job.longitude }}
                markers={[{ lat: job.latitude, lng: job.longitude, label: 'J' }]}
                height="300px"
              />
            </section>
          </div>

          <div className="space-y-6">
            {isMyJob && (job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS') ? (
              <Chat jobId={jobId} />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-xl">◫</div>
                <h2 className="mt-4 font-black">Job chat</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">{job.status === 'COMPLETED' || job.status === 'CANCELLED' ? 'Chat is closed for this job.' : 'Chat opens after you accept the job.'}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}


