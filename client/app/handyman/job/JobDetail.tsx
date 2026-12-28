'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import ReportBlock from '@/components/ReportBlock';
import Chat from '@/components/Chat';
import dynamic from 'next/dynamic';
import { Screen, TopBar, Avatar, Stars, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { categoryLabel, categoryIcon, formatMoney, formatTime, shortJobId, statusLabel, DELETED_USER } from '@/lib/jobs';

const HandymenMap = dynamic(() => import('@/components/HandymenMap'), {
  ssr: false,
  loading: () => <div className="h-[200px] animate-pulse rounded-2xl bg-white/50" />,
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
    customerScore?: number | null;
    customerScoreCount?: number;
  };
  handymanHasRated?: boolean;
  handyman?: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  tripSharingExpiresAt?: string | null;
}

export default function HandymanJobDetail() {
  const router = useRouter();
  const searchParams = useSearchParams();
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
  const [showChat, setShowChat] = useState(false);
  const [custRating, setCustRating] = useState(0);
  const [custReview, setCustReview] = useState('');

  const jobId = searchParams.get('id') ?? '';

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
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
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

  const afterBlock = () => {
    setShowChat(false);
    // Jobs that had not started are no longer mine to see.
    if (job?.status === 'PENDING' || job?.status === 'ACCEPTED') router.push('/handyman/dashboard');
    else void fetchJob();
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

  const submitCustomerRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (custRating < 1) {
      setActionError('Choose a star rating first.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    try {
      const response = await api.post(`/jobs/${jobId}/rate-customer`, { rating: custRating, review: custReview.trim().slice(0, 1000) });
      setJob(response.data);
      setActionSuccess('Thanks, your review was saved.');
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not save your review. Please try again.');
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
    return <LoadingScreen />;
  }

  if (!job) {
    return (
      <Screen>
        <TopBar back="/handyman/dashboard" title="Job" />
        <div className="glass-card mt-6 p-6 text-center font-bold">Job not found</div>
      </Screen>
    );
  }

  const isMyJob = job.handyman?.id === user?.id;
  const customerFirst = job.customer.name.split(' ')[0];
  const awaitingExtension = Boolean(job.extensionPrice && !job.finalPrice);
  const customerDeleted = job.customer.name === DELETED_USER; // its place is erased too
  const placeIsExact = isMyJob && job.status !== 'PENDING';
  const canChat = isMyJob && (job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS');
  const isClosed = ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(job.status);

  const headline =
    job.status === 'PENDING'
      ? isMyJob ? `${customerFirst} requested you` : 'Open job near you'
      : job.status === 'ACCEPTED'
        ? sharingActive ? `Sharing your trip to ${customerFirst}` : `Head to ${customerFirst}`
        : job.status === 'IN_PROGRESS'
          ? awaitingExtension ? `Waiting for ${customerFirst} to approve the price` : 'Work in progress'
          : job.status === 'COMPLETED' ? 'Job completed' : 'Job closed';

  const steps = [
    { label: 'Requested', time: job.createdAt, done: true, icon: 'receipt' },
    { label: 'Accepted', time: job.acceptedAt, done: Boolean(job.acceptedAt) || ['IN_PROGRESS', 'COMPLETED'].includes(job.status), icon: 'user' },
    { label: 'Work in progress', time: job.startedAt, done: job.status === 'IN_PROGRESS' || job.status === 'COMPLETED', icon: 'wrench' },
    { label: 'Completed', time: job.completedAt, done: job.status === 'COMPLETED', icon: 'shield' },
  ];
  const activeStep = steps.findIndex((step) => !step.done);

  return (
    <Screen>
      <TopBar
        back="/handyman/dashboard"
        title={`Job ${shortJobId(job.id)}`}
        right={canChat ? <button type="button" onClick={() => setShowChat(true)} aria-label={`Message ${customerFirst}`} className="glass-circle"><Icon name="chat" /></button> : undefined}
      />

      {actionError && <p role="alert" className="alert-error mb-3">{actionError}</p>}
      {actionSuccess && <p role="status" className="alert-success mb-3">{actionSuccess}</p>}

      <div className="space-y-4 pb-36">
        <section className="glass-card space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-start gap-2 text-[17px] font-bold leading-snug">
              {!isClosed && <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-600 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-mint-600" /></span>}
              {headline}
            </p>
            <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-1 text-xs font-bold text-slate-700">{statusLabel(job.status)}</span>
          </div>
          {!customerDeleted && (
            <div className="relative h-[200px] overflow-hidden rounded-2xl border border-white/60">
              <HandymenMap center={{ lat: job.latitude, lng: job.longitude }} centerLabel="Job" handymen={[]} height="200px" zoom={14}>
                <span className="absolute bottom-7 left-2.5 z-[2] flex max-w-[calc(100%-4.5rem)] text-ink items-center gap-1.5 rounded-full border border-white/70 bg-white/85 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                  <Icon name="pin" className="h-4 w-4 shrink-0 text-primary-600" />
                  <span className="truncate">{!placeIsExact ? 'Approximate area' : job.address || `${job.latitude.toFixed(4)}, ${job.longitude.toFixed(4)}`}</span>
                </span>
              </HandymenMap>
            </div>
          )}
          {!customerDeleted && placeIsExact && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${job.latitude}%2C${job.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full py-2.5 text-sm"
            >
              <Icon name="navigate" className="h-4 w-4" />Get directions
            </a>
          )}
        </section>

        <section className="glass-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={job.customer.name} ring />
              <div className="min-w-0">
                <p className="truncate text-lg font-bold">{job.customer.name}</p>
                <p className="flex items-center gap-1 text-sm text-slate-600">
                  Customer
                  {job.customer.customerScore && job.customer.customerScoreCount ? (
                    <span className="inline-flex items-center gap-0.5 font-semibold text-slate-700">
                      · <Icon name="star" filled className="h-3.5 w-3.5 text-primary-400" /> {job.customer.customerScore.toFixed(1)} ({job.customer.customerScoreCount})
                    </span>
                  ) : <span> · New customer</span>}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {isMyJob && job.customer.phone && !isClosed && (
                <a href={`tel:${job.customer.phone}`} aria-label={`Call ${customerFirst}`} className="glass-circle"><Icon name="phone" /></a>
              )}
              {canChat && (
                <button type="button" onClick={() => setShowChat(true)} aria-label={`Message ${customerFirst}`} className="glass-circle bg-primary-400/90 hover:bg-primary-300"><Icon name="chat" /></button>
              )}
            </div>
          </div>
          {!customerDeleted && (
            <div className="mt-3"><ReportBlock person={job.customer} jobId={job.id} onBlocked={afterBlock} /></div>
          )}
        </section>

        {job.status === 'ACCEPTED' && isMyJob && (
          <section className="glass-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">Share your trip</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {sharingActive
                    ? `${customerFirst} can see your location until ${new Date(sharingExpiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, or until you start the job.`
                    : 'Optional. Lets the customer see you on the way. Stops when you start the job, after 2 hours, or when you turn it off.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sharingActive}
                aria-label="Share your trip"
                onClick={() => setTripSharing(!sharingActive)}
                disabled={actionLoading}
                className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${sharingActive ? 'bg-primary-400' : 'bg-slate-300'}`}
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${sharingActive ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
            {sharingActive && <p className="mt-2 flex items-center gap-2 text-xs font-bold text-mint-700"><i className="h-2 w-2 animate-pulse rounded-full bg-mint-600" />Sharing your location</p>}
            {sharingError && <p role="alert" className="mt-2 text-xs font-semibold text-primary-800">{sharingError}</p>}
          </section>
        )}

        {job.status === 'IN_PROGRESS' && isMyJob && (
          <section className="glass-card p-4">
            <div className="flex items-center gap-2">
              <Icon name="receipt" className="h-5 w-5 text-slate-600" />
              <p className="text-lg font-bold">Price change</p>
              {awaitingExtension && <span className="ml-auto rounded-full bg-primary-400 px-3 py-1 text-sm font-bold text-[#261a00]">+{formatMoney(job.extensionPrice)}</span>}
            </div>
            {awaitingExtension ? (
              <p className="mt-1 text-sm text-slate-600">Sent to {customerFirst}. You can complete the job once they approve or decline it.</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-slate-600">Found more work than expected? Ask {customerFirst} to approve an extra amount.</p>
                <div className="mt-3 flex gap-2">
                  <label htmlFor="extension" className="sr-only">Additional amount</label>
                  <input id="extension" type="number" min="1" step="any" inputMode="numeric" value={extensionPrice} onChange={(e) => setExtensionPrice(e.target.value)} placeholder="Additional amount (UGX)" className="field py-3" />
                  <button onClick={requestExtension} disabled={actionLoading} className="btn-dark shrink-0 px-5 py-3">{actionLoading ? 'Sending…' : 'Send'}</button>
                </div>
              </>
            )}
          </section>
        )}

        <section className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Job progress</h2>
            <span className="text-xs font-semibold text-slate-600">Step {activeStep === -1 ? steps.length : activeStep + 1} of {steps.length}</span>
          </div>
          <ol className="space-y-1.5">
            {steps.map((step, index) => {
              const active = index === activeStep && !isClosed;
              return (
                <li key={step.label} className={`flex items-center gap-3 rounded-2xl p-2 ${active ? 'border border-white/60 bg-white/50' : ''}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${step.done ? 'bg-mint-200 text-mint-700' : active ? 'bg-primary-400 text-[#261a00]' : 'border border-slate-300/80 text-slate-400'}`}>
                    <Icon name={step.done ? 'check' : step.icon} className="h-4 w-4" strokeWidth={step.done ? 2.5 : 1.8} />
                  </span>
                  <span className={`flex-1 text-[15px] ${step.done || active ? 'font-semibold' : 'text-slate-500'}`}>{step.label}</span>
                  {active ? <span className="rounded-full bg-primary-400 px-2.5 py-0.5 text-xs font-bold text-[#261a00]">Active</span> : <span className="text-xs text-slate-500">{step.done ? formatTime(step.time) : 'Pending'}</span>}
                </li>
              );
            })}
          </ol>
        </section>

        <section className="glass-card p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-400 text-[#261a00]"><Icon name={categoryIcon(job.category)} /></span>
            <div>
              <p className="eyebrow">Service</p>
              <p className="font-bold">{categoryLabel(job.category)}</p>
            </div>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-slate-700">{job.description}</p>
          <dl className="mt-3 divide-y divide-white/70 border-t border-white/70 text-sm">
            <div className="flex justify-between py-2.5"><dt className="text-slate-600">Base estimate (indicative)</dt><dd className="font-semibold">{formatMoney(job.basePrice)}</dd></div>
            {job.extensionPrice ? <div className="flex justify-between py-2.5"><dt className="text-slate-600">Extra work</dt><dd className="font-semibold">+{formatMoney(job.extensionPrice)}</dd></div> : null}
            {job.finalPrice ? <div className="flex justify-between py-2.5"><dt className="font-semibold">Agreed total</dt><dd className="font-bold">{formatMoney(job.finalPrice)}</dd></div> : null}
          </dl>
        </section>

        {job.status === 'COMPLETED' && isMyJob && !job.handymanHasRated ? (
          <form onSubmit={submitCustomerRating} className="glass-card p-4">
            <p className="font-bold">Rate {customerFirst}</p>
            <p className="mt-0.5 text-sm text-slate-600">How was the job from your side? Your review helps other handymen decide.</p>
            <div className="mt-3 flex justify-center gap-2" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" role="radio" aria-checked={custRating === star} aria-label={`${star} star${star > 1 ? 's' : ''}`} onClick={() => setCustRating(star)}
                  className="rounded-full p-1 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500">
                  <Icon name="star" filled={star <= custRating} className={`h-9 w-9 ${star <= custRating ? 'text-primary-400' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
            <label htmlFor="cust-review" className="sr-only">Add a note</label>
            <textarea id="cust-review" value={custReview} onChange={(e) => setCustReview(e.target.value)} maxLength={900} rows={3}
              placeholder="Optional note, for example: clear directions, ready on time" className="field mt-3 w-full resize-none" />
            <button type="submit" disabled={actionLoading || custRating < 1} className="btn-primary mt-3 w-full">{actionLoading ? 'Saving…' : 'Submit review'}</button>
          </form>
        ) : null}

        {job.status === 'COMPLETED' && isMyJob && job.handymanHasRated ? (
          <section className="glass-card p-4">
            <p className="font-bold">Thanks for your review</p>
            <p className="mt-1 text-sm text-slate-600">Reviews are private. {customerFirst} only sees an overall rating on their profile, never who left it or what it said.</p>
          </section>
        ) : null}
      </div>

      {(job.status === 'PENDING' && (!job.handyman || isMyJob)) || (isMyJob && (job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS')) ? (
        <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-md gap-2 rounded-[2rem] border border-white/70 bg-[#fdf6e3]/90 p-2 shadow-[0_12px_40px_rgba(18,28,42,.14)] backdrop-blur-xl md:max-w-xl">
            {job.status === 'PENDING' && (
              <>
                {isMyJob && <button onClick={rejectJob} disabled={actionLoading} className="btn-secondary px-5">Decline</button>}
                <button onClick={acceptJob} disabled={actionLoading} className="btn-primary flex-1">
                  {actionLoading ? 'Accepting…' : job.handyman ? 'Accept request' : 'Accept job'}
                </button>
              </>
            )}
            {job.status === 'ACCEPTED' && (
              <button onClick={startJob} disabled={actionLoading} className="btn-primary flex-1">{actionLoading ? 'Starting…' : <>I&apos;ve arrived · Start job</>}</button>
            )}
            {job.status === 'IN_PROGRESS' && (
              <button onClick={completeJob} disabled={actionLoading || awaitingExtension} className="btn-primary flex-1">
                {awaitingExtension ? 'Waiting for price approval' : actionLoading ? 'Completing…' : <><Icon name="checkCircle" />Mark job complete</>}
              </button>
            )}
          </div>
        </div>
      ) : null}

      {showChat && (
        <Chat
          jobId={jobId}
          peerId={job.customer.id}
          peerName={job.customer.name}
          subtitle={`${statusLabel(job.status)} · ${categoryLabel(job.category)}`}
          quickReplies={job.status === 'ACCEPTED' ? ['On my way', 'I have arrived', 'Running a few minutes late'] : ['Work is going well', 'Almost done', 'Please check the work']}
          onClose={() => setShowChat(false)}
          onBlocked={afterBlock}
        />
      )}
    </Screen>
  );
}
