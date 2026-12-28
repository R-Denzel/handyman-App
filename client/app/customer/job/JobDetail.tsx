'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import ReportBlock from '@/components/ReportBlock';
import Chat from '@/components/Chat';
import dynamic from 'next/dynamic';
import { formatApproxDistance, distanceKm, formatLiveDistance } from '@/lib/format';
import { Screen, TopBar, Avatar, Stars, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { categoryLabel, categoryIcon, formatMoney, formatTime, shortJobId, statusLabel, DELETED_USER } from '@/lib/jobs';

const HandymenMap = dynamic(() => import('@/components/HandymenMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-[200px] animate-pulse rounded-2xl bg-white/50" />,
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
  customerHasRated?: boolean;
  tripSharingExpiresAt?: string | null;
}

interface Handyman {
  id: string;
  name: string;
  phone?: string;
  bio?: string;
  rating?: number;
  ratingCount?: number;
  topRated?: boolean;
  totalJobs: number;
  distance: number;
  serviceCategories?: string[];
  approximateLocation?: { latitude: number; longitude: number };
}

export default function JobDetail() {
  const router = useRouter();
  const searchParams = useSearchParams();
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
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [showChat, setShowChat] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [roadRoute, setRoadRoute] = useState<{ distanceKm: number; durationMin: number; path: Array<[number, number]>; updatedAt: string } | null>(null);
  const [locationUpdates, setLocationUpdates] = useState<Array<{ latitude: number; longitude: number; timestamp: string }>>([]);

  const jobId = searchParams.get('id') ?? '';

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
        window.history.replaceState(null, '', `${window.location.pathname}?id=${encodeURIComponent(jobId)}`);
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

  // While no handyman is chosen, show the available ones on the job map too.
  const waitingForChoice = job?.status === 'PENDING' && !job?.handyman;
  useEffect(() => {
    if (!waitingForChoice) return;
    api.get(`/jobs/${jobId}/handymen`)
      .then((response) => setHandymen(response.data))
      .catch(() => undefined);
  }, [waitingForChoice, jobId]);

  const fetchLocationUpdates = async () => {
    try {
      const response = await api.get(`/location/job/${jobId}`);
      // The API returns newest first; keep oldest-to-newest so the last entry is the latest position.
      setLocationUpdates([...response.data].reverse());
    } catch (error) {
      console.error('Failed to fetch location updates:', error);
    }
  };

  // Road route and arrival time from OSRM (via our server), refreshed as the handyman moves.
  const sharingNow = Boolean(job && job.status === 'ACCEPTED' && job.tripSharingExpiresAt && new Date(job.tripSharingExpiresAt).getTime() > Date.now());
  const lastFix = locationUpdates.length > 0 ? locationUpdates[locationUpdates.length - 1] : null;
  const lastFixKey = lastFix ? `${lastFix.latitude.toFixed(4)},${lastFix.longitude.toFixed(4)}` : '';
  useEffect(() => {
    if (!sharingNow || !lastFixKey) {
      setRoadRoute(null);
      return;
    }
    let cancelled = false;
    api.get(`/location/job/${jobId}/route`)
      .then((response) => { if (!cancelled) setRoadRoute(response.data); })
      .catch(() => { if (!cancelled) setRoadRoute(null); }); // falls back to the straight line
    return () => { cancelled = true; };
  }, [sharingNow, lastFixKey, jobId]);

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

  const afterBlock = () => {
    setShowChat(false);
    void fetchJob();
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
      const text = [reviewTags.join(' · '), review.trim()].filter(Boolean).join('. ');
      const response = await api.post(`/jobs/${jobId}/rate`, { rating, review: text.slice(0, 1000) });
      setJob(response.data);
      setShowReview(false);
    } catch (error: any) {
      setActionError(error.response?.data?.error || 'Could not save your review. Please try again.');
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
        <TopBar back="/customer/jobs" title="Job" />
        <div className="glass-card mt-6 p-6 text-center">
          <p className="font-bold">Job not found</p>
          {actionError && <p className="mt-1 text-sm text-slate-600">{actionError}</p>}
        </div>
      </Screen>
    );
  }

  const tripSharingActive = Boolean(job.tripSharingExpiresAt && new Date(job.tripSharingExpiresAt).getTime() > Date.now());

  const latestPosition = tripSharingActive && locationUpdates.length > 0 ? locationUpdates[locationUpdates.length - 1] : null;
  // Within ~200 m as the crow flies, road routing can loop around the block, so say "nearby" instead
  const isNearby = !!(job && latestPosition && distanceKm({ lat: latestPosition.latitude, lng: latestPosition.longitude }, { lat: job.latitude, lng: job.longitude }) < 0.2);
  const handymanName = job.handyman?.name || 'Your handyman';
  const awaitingExtension = job.status === 'IN_PROGRESS' && Boolean(job.extensionPrice) && !job.finalPrice;
  const isClosed = ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(job.status);
  const canChat = (job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS') && Boolean(job.handyman);

  const headline =
    job.status === 'PENDING'
      ? job.handyman ? `Waiting for ${handymanName} to accept` : 'Choose a handyman'
      : job.status === 'ACCEPTED'
        ? tripSharingActive ? (roadRoute ? (isNearby ? `${handymanName} is arriving now` : `${handymanName} arrives in about ${roadRoute.durationMin} min`) : `${handymanName} is on the way`) : `${handymanName} accepted your request`
        : job.status === 'IN_PROGRESS'
          ? awaitingExtension ? 'Price change needs your approval' : 'Work in progress'
          : job.status === 'COMPLETED'
            ? 'Work completed'
            : job.status === 'CANCELLED' ? 'Request cancelled' : 'Request declined';

  const steps = [
    { label: 'Requested', time: job.createdAt, done: true, icon: 'receipt' },
    { label: job.handyman ? `${handymanName} accepted` : 'Handyman accepts', time: job.acceptedAt, done: Boolean(job.acceptedAt) || ['IN_PROGRESS', 'COMPLETED'].includes(job.status), icon: 'user' },
    { label: 'Work in progress', time: job.startedAt, done: job.status === 'IN_PROGRESS' || job.status === 'COMPLETED', icon: 'wrench' },
    { label: 'Completed', time: job.completedAt, done: job.status === 'COMPLETED', icon: 'shield' },
  ];
  const activeStep = steps.findIndex((step) => !step.done);
  const stepNumber = activeStep === -1 ? steps.length : activeStep + 1;

  const toggleTag = (tag: string) =>
    setReviewTags((previous) => (previous.includes(tag) ? previous.filter((item) => item !== tag) : [...previous, tag]));

  return (
    <Screen>
      <TopBar
        back="/customer/jobs"
        title={`Job ${shortJobId(job.id)}`}
        right={
          canChat ? (
            <button type="button" onClick={() => setShowChat(true)} aria-label={`Message ${handymanName}`} className="glass-circle"><Icon name="chat" /></button>
          ) : undefined
        }
      />

      {actionError && <p role="alert" className="alert-error mb-3">{actionError}</p>}

      <div className="space-y-4 pb-32">
        {/* Status and map */}
        <section className="glass-card space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="flex items-start gap-2 text-[17px] font-bold leading-snug">
              {!isClosed && (
                <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-600 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-mint-600" /></span>
              )}
              {headline}
            </p>
            {!isClosed ? <span className="pill-live shrink-0">Live</span> : <span className="shrink-0 rounded-full bg-white/70 px-2.5 py-1 text-xs font-bold text-slate-600">{job.status === 'COMPLETED' ? 'Done' : 'Closed'}</span>}
          </div>
          <div className={`relative overflow-hidden rounded-2xl border border-white/60 ${latestPosition ? 'h-[280px]' : 'h-[200px]'}`}>
            <HandymenMap
              center={{ lat: job.latitude, lng: job.longitude }}
              centerLabel="Job"
              handymen={latestPosition
                ? [{ id: 'trip', name: handymanName, latitude: latestPosition.latitude, longitude: latestPosition.longitude }]
                : waitingForChoice
                  ? handymen.filter((h) => h.approximateLocation).map((h) => ({ id: h.id, name: h.name, latitude: h.approximateLocation!.latitude, longitude: h.approximateLocation!.longitude }))
                  : []}
              animate={waitingForChoice}
              routeFrom={latestPosition ? { lat: latestPosition.latitude, lng: latestPosition.longitude } : null}
              routePath={latestPosition && roadRoute ? roadRoute.path : null}
              onSelect={waitingForChoice ? () => setShowHandymen(true) : undefined}
              height={latestPosition ? '280px' : '200px'}
              zoom={14}
            >
              <span className="absolute bottom-7 left-2.5 z-[2] flex max-w-[calc(100%-4.5rem)] text-ink items-center gap-1.5 rounded-full border border-white/70 bg-white/85 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                <Icon name="pin" className="h-4 w-4 shrink-0 text-primary-600" />
                <span className="truncate">{job.address || 'Pinned job location'}</span>
              </span>
              {latestPosition && (
                <span className="absolute left-14 top-3 z-[2] flex items-center gap-1.5 rounded-full border border-white/70 bg-[#121c2a]/90 px-3 py-1.5 text-xs font-bold text-primary-300 backdrop-blur">
                  <i className="h-2 w-2 animate-pulse rounded-full bg-primary-400" />
                  {roadRoute
                    ? `${isNearby ? 'Arriving now' : `${roadRoute.durationMin <= 1 ? 'Arriving' : `${roadRoute.durationMin} min`} · ${roadRoute.distanceKm} km`}`
                    : formatLiveDistance(distanceKm({ lat: latestPosition.latitude, lng: latestPosition.longitude }, { lat: job.latitude, lng: job.longitude }))}
                </span>
              )}
            </HandymenMap>
          </div>
          {job.status === 'ACCEPTED' && (
            <p className="text-xs text-slate-600">
              {tripSharingActive
                ? roadRoute
                  ? isNearby
                    ? `${handymanName} is very close. Sharing ends when they arrive and start the job.`
                    : `Estimated arrival ${new Date(Date.now() + roadRoute.durationMin * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} by road (${roadRoute.durationMin} min, ${roadRoute.distanceKm} km). Based on typical driving speeds, not live traffic. Sharing ends when they arrive and start the job.`
                  : `${handymanName} is sharing their trip. Sharing ends when they arrive and start the job.`
                : `${handymanName} isn't sharing their location. They can choose to share it while travelling to you.`}
            </p>
          )}
        </section>

        {/* Handyman */}
        {job.handyman && (
          <section className="glass-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={job.handyman.name} ring />
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold">{job.handyman.name}</p>
                  <p className="text-sm text-slate-600">{categoryLabel(job.category)} · your handyman</p>
                </div>
              </div>
              {canChat && (
                <button type="button" onClick={() => setShowChat(true)} aria-label={`Message ${handymanName}`} className="glass-circle bg-primary-400/90 hover:bg-primary-300">
                  <Icon name="chat" />
                </button>
              )}
            </div>
            {job.handyman.name !== DELETED_USER && (
              <div className="mt-3"><ReportBlock person={job.handyman} jobId={job.id} onBlocked={afterBlock} /></div>
            )}
          </section>
        )}

        {/* Price change request */}
        {awaitingExtension && (
          <section className="glass-card border-primary-300/70 bg-white/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Icon name="receipt" className="h-5 w-5 text-slate-600" />
                <p className="text-lg font-bold">Price change</p>
              </div>
              <span className="rounded-full bg-primary-400 px-3 py-1 text-sm font-bold text-[#261a00]">+{formatMoney(job.extensionPrice)}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {handymanName} asked for {formatMoney(job.extensionPrice)} more, for a new total of {formatMoney(job.basePrice + (job.extensionPrice || 0))}.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button onClick={() => respondToExtension('decline')} disabled={actionLoading} className="btn-secondary py-3">Decline</button>
              <button onClick={() => respondToExtension('approve')} disabled={actionLoading} className="btn-primary py-3">{actionLoading ? 'Saving…' : 'Approve'}</button>
            </div>
          </section>
        )}

        {/* Progress */}
        <section className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Job progress</h2>
            <span className="text-xs font-semibold text-slate-600">{isClosed && job.status !== 'COMPLETED' ? 'Closed' : `Step ${stepNumber} of ${steps.length}`}</span>
          </div>
          <ol className="space-y-1.5">
            {steps.map((step, index) => {
              const active = index === activeStep && !isClosed;
              return (
                <li key={step.label} className={`flex items-center gap-3 rounded-2xl p-2 ${active ? 'border border-white/60 bg-white/50' : ''}`}>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${step.done ? 'bg-mint-200 text-mint-700' : active ? 'bg-primary-400 text-[#261a00]' : 'border border-slate-300/80 text-slate-400'}`}>
                    <Icon name={step.done ? 'check' : step.icon} className="h-4 w-4" strokeWidth={step.done ? 2.5 : 1.8} />
                  </span>
                  <span className={`flex-1 text-[15px] ${step.done || active ? 'font-semibold text-ink' : 'text-slate-500'}`}>{step.label}</span>
                  {active ? (
                    <span className="rounded-full bg-primary-400 px-2.5 py-0.5 text-xs font-bold text-[#261a00]">Active</span>
                  ) : (
                    <span className="text-xs text-slate-500">{step.done ? formatTime(step.time) : 'Pending'}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        {/* Details */}
        <section className="glass-card p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-400 text-[#261a00]"><Icon name={categoryIcon(job.category)} /></span>
            <div>
              <p className="eyebrow">Requested service</p>
              <p className="font-bold">{categoryLabel(job.category)}</p>
            </div>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-[15px] leading-7 text-slate-700">{job.description}</p>
          <dl className="mt-3 divide-y divide-white/70 border-t border-white/70 text-sm">
            <div className="flex justify-between py-2.5"><dt className="text-slate-600">Base estimate (indicative)</dt><dd className="font-semibold">{formatMoney(job.basePrice)}</dd></div>
            {job.extensionPrice ? <div className="flex justify-between py-2.5"><dt className="text-slate-600">Extra work requested</dt><dd className="font-semibold">+{formatMoney(job.extensionPrice)}</dd></div> : null}
            {job.finalPrice ? <div className="flex justify-between py-2.5"><dt className="font-semibold">Agreed total</dt><dd className="font-bold">{formatMoney(job.finalPrice)}</dd></div> : null}
          </dl>
        </section>

        {job.status === 'COMPLETED' && job.customerHasRated ? (
          <section className="glass-card p-4">
            <p className="font-bold">Thanks for your review</p>
            <p className="mt-1 text-sm text-slate-600">Reviews are private. {handymanName.split(' ')[0]} only sees an overall rating on their profile, never who left it or what it said.</p>
          </section>
        ) : null}
      </div>

      {/* Bottom actions */}
      <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md gap-2 rounded-[2rem] border border-white/70 bg-[#fdf6e3]/90 p-2 shadow-[0_12px_40px_rgba(18,28,42,.14)] backdrop-blur-xl md:max-w-xl">
          {job.status === 'PENDING' && !job.handyman && (
            <>
              <button onClick={cancelJob} disabled={actionLoading} className="btn-secondary px-5">Cancel request</button>
              <button onClick={fetchHandymen} disabled={handymenLoading} className="btn-primary flex-1">
                {handymenLoading ? 'Finding…' : 'Find a handyman'}
              </button>
            </>
          )}
          {job.status === 'PENDING' && job.handyman && (
            <button onClick={cancelJob} disabled={actionLoading} className="btn-secondary flex-1">Cancel request</button>
          )}
          {canChat && (
            <button onClick={() => setShowChat(true)} className="btn-primary flex-1"><Icon name="chat" />Message {handymanName.split(' ')[0]}</button>
          )}
          {job.status === 'COMPLETED' && job.handyman && !job.customerHasRated && (
            <button onClick={() => setShowReview(true)} className="btn-primary flex-1"><Icon name="star" />Rate {handymanName.split(' ')[0]}</button>
          )}
          {(job.status === 'CANCELLED' || job.status === 'REJECTED' || (job.status === 'COMPLETED' && (job.customerHasRated || !job.handyman))) && (
            <button onClick={() => router.push('/customer/create-job')} className="btn-primary flex-1"><Icon name="plus" />New request</button>
          )}
        </div>
      </div>

      {showChat && job.handyman && (
        <Chat
          jobId={jobId}
          peerId={job.handyman.id}
          peerName={job.handyman.name}
          subtitle={`${statusLabel(job.status)} · ${categoryLabel(job.category)}`}
          quickReplies={job.status === 'ACCEPTED' ? ['When will you arrive?', 'The gate is open', 'Please call when you are close'] : ['Thank you!', 'How is it going?', 'Please send an update']}
          onClose={() => setShowChat(false)}
          onBlocked={afterBlock}
        />
      )}

      {showReview && job.handyman && (
        <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="review-title"
          onClick={(event) => { if (event.target === event.currentTarget) setShowReview(false); }}>
          <form onSubmit={submitRating} className="w-full max-w-md rounded-t-[2rem] bg-gradient-to-b from-[#f8f9ff] to-[#fbefd2] p-6 shadow-2xl sm:rounded-[2rem]">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <span className="rounded-full bg-mint-200/80 px-3 py-1.5 text-sm font-semibold text-mint-700">{shortJobId(job.id)} · {categoryLabel(job.category)}</span>
              <button type="button" onClick={() => setShowReview(false)} aria-label="Close" className="glass-circle h-10 w-10 bg-white"><Icon name="close" className="h-4 w-4" /></button>
            </div>
            <h2 id="review-title" className="mt-3 text-[28px] font-bold tracking-tight">Work Completed!</h2>
            {job.finalPrice || job.basePrice ? <p className="text-sm text-slate-600">Total {formatMoney(job.finalPrice || job.basePrice)} · pay {handymanName.split(' ')[0]} as you agreed.</p> : null}
            <p className="mt-5 text-center text-lg font-semibold">How was your experience with {handymanName.split(' ')[0]}?</p>
            <div className="mt-3 flex justify-center gap-2" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" role="radio" aria-checked={rating === star} aria-label={`${star} star${star > 1 ? 's' : ''}`} onClick={() => setRating(star)}
                  className="transition hover:scale-110">
                  <Icon name="star" filled={star <= rating} className={`h-10 w-10 ${star <= rating ? 'text-primary-400' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {['On time', 'Clean work', 'Great communication', 'Fair price'].map((tag) => (
                <button key={tag} type="button" aria-pressed={reviewTags.includes(tag)} onClick={() => toggleTag(tag)} className={`chip ${reviewTags.includes(tag) ? 'chip-active' : ''}`}>{tag}</button>
              ))}
            </div>
            <label htmlFor="review-note" className="sr-only">Add a note</label>
            <textarea id="review-note" value={review} onChange={(e) => setReview(e.target.value)} maxLength={900} rows={3}
              placeholder={`Add a note for ${handymanName.split(' ')[0]} (optional)…`} className="field mt-4 resize-none" />
            {actionError && <p role="alert" className="alert-error mt-3">{actionError}</p>}
            <button type="submit" disabled={actionLoading || rating < 1} className="btn-primary mt-4 w-full">
              {actionLoading ? 'Saving…' : <>Submit review <Icon name="arrowRight" /></>}
            </button>
            <button type="button" onClick={() => setShowReview(false)} className="mt-2 w-full py-2 text-sm font-semibold text-slate-600">Not now</button>
          </form>
        </div>
      )}

      {showHandymen && (
        <div
          className="fixed inset-0 z-[1000] flex items-end justify-center bg-ink/40 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="available-handymen-title"
          onClick={(event) => { if (event.target === event.currentTarget) setShowHandymen(false); }}
        >
          <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-[2rem] bg-gradient-to-b from-[#f8f9ff] to-[#fbefd2] shadow-2xl sm:rounded-[2rem] md:max-w-2xl">
            <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-mint-200 text-mint-700 ring-4 ring-mint-100"><Icon name="check" strokeWidth={2.5} /></span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.14em] text-mint-700">Request posted · {shortJobId(job.id)}</p>
                  <h2 id="available-handymen-title" className="text-xl font-bold leading-tight">
                    {handymen.length > 0
                      ? `${handymen.length} ${categoryLabel(job.category).toLowerCase()} pro${handymen.length === 1 ? '' : 's'} nearby`
                      : 'No one available nearby yet'}
                  </h2>
                </div>
              </div>
              <button onClick={() => setShowHandymen(false)} aria-label="Close" className="glass-circle h-10 w-10 bg-white"><Icon name="close" className="h-4 w-4" /></button>
            </div>

            {actionError && <p role="alert" className="alert-error mx-5 mb-2">{actionError}</p>}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
              <div className="h-[200px] overflow-hidden rounded-2xl border border-white/70">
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
                  height="200px"
                  zoom={13}
                />
              </div>

              <div className="mt-3 space-y-2.5">
                {handymen.length === 0 ? (
                  <div className="glass-card p-5 text-center text-sm text-slate-600">
                    <p className="font-bold text-ink">We&apos;ll keep your request open</p>
                    <p className="mt-1">No available professional offers this service within 10 km right now. Nearby pros will still see your request, and you can check again later.</p>
                  </div>
                ) : (
                  handymen.map((handyman, index) => (
                    <div
                      key={handyman.id}
                      id={`handyman-${handyman.id}`}
                      onMouseEnter={() => setSelectedHandyman(handyman.id)}
                      className={`rounded-3xl border p-3.5 transition ${selectedHandyman === handyman.id ? 'border-primary-400 bg-white' : 'border-white/80 bg-white/60'}`}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={handyman.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-bold">{handyman.name}</h3>
                          {(index === 0 || handyman.topRated) && (
                            <p className="mb-0.5 flex gap-1">
                              {index === 0 && handymen.length > 1 && <span className="rounded-full bg-mint-200 px-2 py-0.5 text-[10px] font-bold text-mint-700">Best match</span>}
                              {handyman.topRated && <span className="rounded-full bg-primary-400 px-2 py-0.5 text-[10px] font-bold text-[#261a00]">Top rated</span>}
                            </p>
                          )}
                          <p className="flex items-center gap-1 text-xs text-slate-600">
                            <Icon name="star" filled className="h-3.5 w-3.5 text-primary-400" />
                            {handyman.rating && handyman.ratingCount ? `${handyman.rating.toFixed(1)} (${handyman.ratingCount})` : 'New'} · {handyman.totalJobs} job{handyman.totalJobs === 1 ? '' : 's'} · {formatApproxDistance(handyman.distance)}
                          </p>
                        </div>
                        <button onClick={() => selectHandyman(handyman.id)} disabled={actionLoading} className="btn-primary shrink-0 px-4 py-2 text-sm">
                          {actionLoading && selectedHandyman === handyman.id ? 'Requesting…' : 'Request'}
                        </button>
                      </div>
                      {handyman.bio && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{handyman.bio}</p>}
                      <div className="mt-1"><ReportBlock person={handyman} onBlocked={() => setHandymen((all) => all.filter((item) => item.id !== handyman.id))} /></div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <p className="border-t border-white/70 px-5 py-3 text-xs text-slate-500">Map icons show approximate areas. You can close this and choose later.</p>
          </div>
        </div>
      )}
    </Screen>
  );
}
