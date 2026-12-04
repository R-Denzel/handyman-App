'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import Map from '@/components/Map';
import Chat from '@/components/Chat';
import dynamic from 'next/dynamic';
import { formatApproxDistance } from '@/lib/format';

const HandymenMap = dynamic(() => import('@/components/HandymenMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-[220px] animate-pulse rounded-xl bg-slate-100" />,
});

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

interface Handyman {
  id: string;
  name: string;
  phone?: string;
  bio?: string;
  rating?: number;
  totalJobs: number;
  distance: number;
  serviceCategories?: string[];
  approximateLocation?: { latitude: number; longitude: number };
}

export default function JobDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user, authReady } = useAuthStore();
  const [job, setJob] = useState<Job | null>(null);
  const [handymen, setHandymen] = useState<Handyman[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHandymen, setShowHandymen] = useState(false);
  const [selectedHandyman, setSelectedHandyman] = useState<string | null>(null);
  const [handymenLoading, setHandymenLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [locationUpdates, setLocationUpdates] = useState<Array<{ latitude: number; longitude: number; timestamp: string }>>([]);

  const jobId = params.id as string;

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    fetchJob();
    fetchLocationUpdates();

    const socket = getSocket();
    const joinJob = () => socket.emit('join-job', jobId);
    const handleJobStatus = (data: Job) => {
      if (data.id === jobId) {
        setJob(data);
      }
    };
    const handleLocation = (data: { jobId?: string; latitude: number; longitude: number; timestamp?: string }) => {
      if (data.jobId && data.jobId !== jobId) return;
      setLocationUpdates((previous) => [
        ...previous,
        { ...data, timestamp: data.timestamp || new Date().toISOString() },
      ]);
    };
    socket.on('connect', joinJob);
    socket.on('job-status-changed', handleJobStatus);
    socket.on('location-updated', handleLocation);
    if (socket.connected) joinJob();

    return () => {
      socket.off('connect', joinJob);
      socket.off('job-status-changed', handleJobStatus);
      socket.off('location-updated', handleLocation);
      socket.emit('leave-job', jobId);
    };
  }, [authReady, jobId, user?.id, user?.role, router]);

  const fetchJob = async () => {
    try {
      const response = await api.get(`/jobs/${jobId}`);
      setJob(response.data);
      // Straight after submitting, pop up the available handymen.
      const params = new URLSearchParams(window.location.search);
      if (params.get('find') === '1') {
        window.history.replaceState(null, '', window.location.pathname);
        if (response.data.status === 'PENDING' && !response.data.handyman) void fetchHandymen();
      }
    } catch (error) {
      console.error('Failed to fetch job:', error);
      setActionError('Could not load this job. Refresh the page or return to your dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const fetchHandymen = async () => {
    setHandymenLoading(true);
    setActionError('');
    try {
      const response = await api.get(`/jobs/${jobId}/handymen`);
      setHandymen(response.data);
      setShowHandymen(true);
    } catch (error) {
      console.error('Failed to fetch handymen:', error);
      setActionError('Could not load nearby handymen. Please try again.');
    } finally {
      setHandymenLoading(false);
    }
  };

  const fetchLocationUpdates = async () => {
    try {
      const response = await api.get(`/location/job/${jobId}`);
      // The API returns newest first; keep oldest-to-newest so the last entry is the latest position.
      setLocationUpdates([...response.data].reverse());
    } catch (error) {
      console.error('Failed to fetch location updates:', error);
    }
  };

  const selectHandyman = async (handymanId: string) => {
    setSelectedHandyman(handymanId);
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/assign`, { handymanId });
      setJob(response.data);
      setShowHandymen(false);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not assign this handyman. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const cancelJob = async () => {
    if (!confirm('Cancel this job request?')) return;
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/cancel`);
      setJob(response.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not cancel this job.');
    } finally {
      setActionLoading(false);
    }
  };

  const respondToExtension = async (decision: 'approve' | 'decline') => {
    if (decision === 'decline' && !confirm('Decline the additional amount? The handyman can propose a different one.')) return;
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/${decision}-extension`);
      setJob(response.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not update the price request. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const submitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      setActionError('Choose a star rating first.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/rate`, { rating, review });
      setJob(response.data);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not save your review. Please try again.');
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

  const tripSharingActive = Boolean(job.tripSharingExpiresAt && new Date(job.tripSharingExpiresAt).getTime() > Date.now());

  const markers = locationUpdates.length > 0 && tripSharingActive
    ? [{
        lat: locationUpdates[locationUpdates.length - 1].latitude,
        lng: locationUpdates[locationUpdates.length - 1].longitude,
        label: 'H',
      }]
    : [{ lat: job.latitude, lng: job.longitude, label: 'J' }];

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 md:px-8">
          <button
            onClick={() => router.push('/customer/dashboard')}
            className="text-sm font-bold text-slate-600 hover:text-primary-700"
          >
            ← Back to Dashboard
          </button>
          <span className="font-black">Handy <span className="text-primary-600">/</span> Job #{job.id.slice(-6).toUpperCase()}</span>
          <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-primary-700">{job.status.replace('_', ' ')}</span>
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-5 py-8 md:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">{['COMPLETED', 'CANCELLED', 'REJECTED'].includes(job.status) ? 'Service request' : 'Active service request'}</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight">{job.category.replace('_', ' ')} service</h1>
            <p className="mt-1 text-slate-500">{job.address || 'Location selected on map'}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-3">
            <p className="text-xs font-bold text-slate-400">CURRENT PRICE</p>
            <p className="mt-1 text-2xl font-black">${job.finalPrice || job.basePrice}</p>
          </div>
        </div>
        {actionError && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{actionError}</p>}
        <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
              <h2 className="text-xl font-black">Job details</h2>
              <div className="space-y-2">
                <p className="mt-4 leading-7 text-slate-700">{job.description}</p>
                <p className="text-sm text-slate-500">Base estimate <strong className="text-slate-900">${job.basePrice}</strong></p>
                {job.extensionPrice && (
                  <p className="text-sm text-slate-500">Additional work requested <strong className="text-slate-900">${job.extensionPrice}</strong></p>
                )}
                {job.finalPrice && (
                  <p className="text-sm text-slate-500">Approved total <strong className="text-slate-900">${job.finalPrice}</strong></p>
                )}
                {job.handyman && (
                  <div className="mt-4 rounded-xl bg-slate-50 p-4">
                    {job.status === 'PENDING' && (
                      <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.1em] text-primary-700">
                        <i className="h-2 w-2 animate-pulse rounded-full bg-primary-500" />Waiting for them to accept
                      </p>
                    )}
                    <p className="font-bold">{job.handyman.name}</p>
                    {job.handyman.phone && (
                      <a href={`tel:${job.handyman.phone}`} className="mt-1 inline-block text-sm font-bold text-primary-700 hover:underline">
                        Call professional · {job.handyman.phone}
                      </a>
                    )}
                  </div>
                )}
              </div>

              {job.status === 'PENDING' && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {!job.handyman && (
                    <button
                      onClick={fetchHandymen}
                      disabled={handymenLoading}
                      className="rounded-xl bg-primary-600 px-6 py-3 font-bold text-white hover:bg-primary-700 disabled:opacity-60"
                    >
                      {handymenLoading ? 'Finding nearby handymen…' : 'Find nearby handymen'}
                    </button>
                  )}
                  <button onClick={cancelJob} disabled={actionLoading} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 disabled:opacity-60">
                    Cancel request
                  </button>
                </div>
              )}

              {job.status === 'IN_PROGRESS' && job.extensionPrice && !job.finalPrice && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-bold text-slate-900">
                    Your handyman asked for ${job.extensionPrice} more, for a new total of ${job.basePrice + job.extensionPrice}.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => respondToExtension('approve')}
                      disabled={actionLoading}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
                    >
                      {actionLoading ? 'Saving…' : 'Approve Extension'}
                    </button>
                    <button
                      onClick={() => respondToExtension('decline')}
                      disabled={actionLoading}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-60"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {job.status === 'COMPLETED' && job.handyman && (
                job.customerRating ? (
                  <div className="mt-4 rounded-xl bg-slate-50 p-4">
                    <p className="text-sm font-bold text-slate-900">Your review</p>
                    <p className="mt-1 text-lg text-amber-500" aria-label={`${job.customerRating} out of 5 stars`}>
                      {'★'.repeat(job.customerRating)}<span className="text-slate-300">{'★'.repeat(5 - job.customerRating)}</span>
                    </p>
                    {job.customerReview && <p className="mt-1 text-sm text-slate-600">{job.customerReview}</p>}
                  </div>
                ) : (
                  <form onSubmit={submitRating} className="mt-4 rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-bold text-slate-900">How did {job.handyman.name} do?</p>
                    <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Star rating">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={rating === star}
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          onClick={() => setRating(star)}
                          className={`text-3xl leading-none ${star <= rating ? 'text-amber-500' : 'text-slate-300 hover:text-amber-300'}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={review}
                      onChange={(e) => setReview(e.target.value)}
                      maxLength={1000}
                      rows={3}
                      placeholder="Tell others about the work (optional)"
                      className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={actionLoading || rating < 1}
                      className="mt-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {actionLoading ? 'Saving…' : 'Submit review'}
                    </button>
                  </form>
                )
              )}
            </section>

            {showHandymen && (
              <div
                className="fixed inset-0 z-[1000] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-6"
                role="dialog"
                aria-modal="true"
                aria-labelledby="available-handymen-title"
                onClick={(event) => { if (event.target === event.currentTarget) setShowHandymen(false); }}
              >
                <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 md:px-6">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[.14em] text-primary-600">Request posted</p>
                      <h2 id="available-handymen-title" className="mt-1 text-xl font-black">
                        {handymen.length > 0
                          ? `${handymen.length} ${job.category.toLowerCase().replace('_', ' ')} pro${handymen.length === 1 ? '' : 's'} available nearby`
                          : 'No one available nearby yet'}
                      </h2>
                    </div>
                    <button onClick={() => setShowHandymen(false)} aria-label="Close" className="rounded-lg px-2.5 py-1.5 text-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700">✕</button>
                  </div>

                  {actionError && <p role="alert" className="mx-5 mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 md:mx-6">{actionError}</p>}
                  <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[1.1fr_1fr] md:overflow-hidden">
                    <div className="h-[240px] p-3 md:h-auto md:min-h-[420px]">
                      <HandymenMap
                        center={{ lat: job.latitude, lng: job.longitude }}
                        centerLabel="Job"
                        handymen={handymen
                          .filter((handyman) => handyman.approximateLocation)
                          .map((handyman) => ({
                            id: handyman.id,
                            name: handyman.name,
                            latitude: handyman.approximateLocation!.latitude,
                            longitude: handyman.approximateLocation!.longitude,
                          }))}
                        animate
                        selectedId={selectedHandyman}
                        onSelect={(id) => {
                          setSelectedHandyman(id);
                          document.getElementById(`handyman-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        height="100%"
                        zoom={13}
                      />
                    </div>

                    <div className="min-h-0 space-y-3 p-3 md:overflow-y-auto md:pr-4">
                      {handymen.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                          <p className="font-extrabold text-slate-900">We&apos;ll keep your request open</p>
                          <p className="mt-1">No available professional offers this service within 10 km right now. Nearby pros will still see your request, and you can check again later.</p>
                        </div>
                      ) : (
                        handymen.map((handyman) => (
                          <div
                            key={handyman.id}
                            id={`handyman-${handyman.id}`}
                            onMouseEnter={() => setSelectedHandyman(handyman.id)}
                            className={`rounded-xl border p-4 transition ${selectedHandyman === handyman.id ? 'border-primary-300 bg-orange-50/60' : 'border-slate-200'}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-900 font-black text-white">{handyman.name.slice(0, 1).toUpperCase()}</div>
                                <div className="min-w-0">
                                  <h3 className="truncate font-extrabold">{handyman.name}</h3>
                                  <p className="text-xs text-slate-500">★ {handyman.rating ? handyman.rating.toFixed(1) : 'New'} · {handyman.totalJobs} job{handyman.totalJobs === 1 ? '' : 's'} · {formatApproxDistance(handyman.distance)}</p>
                                </div>
                              </div>
                              <button
                                onClick={() => selectHandyman(handyman.id)}
                                disabled={actionLoading}
                                className="shrink-0 rounded-lg bg-primary-600 px-4 py-2 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-60"
                              >
                                {actionLoading && selectedHandyman === handyman.id ? 'Requesting…' : 'Request'}
                              </button>
                            </div>
                            {handyman.bio && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{handyman.bio}</p>}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400 md:px-6">Map icons show approximate areas, not exact locations. You can close this and choose later.</p>
                </div>
              </div>
            )}

            {job.status === 'ACCEPTED' && tripSharingActive ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div><p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">On the way</p><h2 className="mt-1 text-xl font-black">Live tracking</h2></div>
                  <span className="flex items-center gap-2 text-xs font-bold text-teal-700"><i className="h-2 w-2 rounded-full bg-teal-500" />Live</span>
                </div>
                <Map
                  center={{ lat: job.latitude, lng: job.longitude }}
                  markers={markers}
                  height="300px"
                />
                <p className="mt-2 text-xs text-slate-500">{job.handyman?.name || 'Your handyman'} is sharing their trip. Sharing ends when they arrive and start the job.</p>
              </section>
            ) : job.status === 'ACCEPTED' ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">On the way</p>
                <h2 className="mt-1 text-xl font-black">Trip location</h2>
                <p className="mt-2 text-sm text-slate-500">{job.handyman?.name || 'Your handyman'} isn&apos;t sharing their location. They can choose to share it while travelling to you.</p>
              </section>
            ) : null}
          </div>

          <div className="space-y-6">
            {(job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS') && job.handyman ? (
              <Chat jobId={jobId} />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-xl">◫</div>
                <h2 className="mt-4 font-black">Job chat</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">{job.status === 'COMPLETED' || job.status === 'CANCELLED' ? 'Chat is closed for this job.' : 'Chat opens once a handyman accepts your request.'}</p>
              </div>
            )}
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">Request progress</p>
              <ol className="mt-5 space-y-5">
                {[
                  ['Request submitted', true],
                  ['Professional assigned', Boolean(job.handyman)],
                  ['Work in progress', job.status === 'IN_PROGRESS' || job.status === 'COMPLETED'],
                  ['Job completed', job.status === 'COMPLETED'],
                ].map(([label, complete]) => (
                  <li key={String(label)} className="flex items-center gap-3">
                    <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-black ${complete ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-400'}`}>{complete ? '✓' : '·'}</span>
                    <span className={`text-sm font-bold ${complete ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}


