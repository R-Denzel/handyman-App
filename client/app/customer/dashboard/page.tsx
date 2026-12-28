'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import dynamic from 'next/dynamic';
import type { MapHandyman } from '@/components/HandymenMap';
import { formatApproxDistance } from '@/lib/format';
import { Screen, BrandBar, Avatar, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { CATEGORIES, categoryLabel, categoryIcon, isActiveStatus, shortJobId, statusLabel } from '@/lib/jobs';

const HandymenMap = dynamic(() => import('@/components/HandymenMap'), {
  ssr: false,
  loading: () => <div className="h-[340px] animate-pulse rounded-2xl bg-white/10" />,
});

interface NearbyHandyman {
  id: string;
  name: string;
  rating?: number;
  ratingCount?: number;
  topRated?: boolean;
  totalJobs: number;
  distance: number;
  serviceCategories: string[];
  approximateLocation: { latitude: number; longitude: number };
}

interface Job {
  id: string;
  description: string;
  category: string;
  status: string;
  basePrice: number;
  extensionPrice?: number;
  finalPrice?: number;
  handyman?: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
}

export default function CustomerDashboard() {
  const router = useRouter();
  const { user, authReady } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationNote, setLocationNote] = useState('Finding your location…');
  const [nearby, setNearby] = useState<NearbyHandyman[]>([]);
  const [selectedHandyman, setSelectedHandyman] = useState<string | null>(null);
  // Map: icons stay put. Live: icons drift around their approximate areas. List: cards.
  const [mapView, setMapView] = useState<'map' | 'live' | 'list'>('live');

  // Where the customer is: the device location, or their saved location.
  useEffect(() => {
    if (!authReady || !user || user.role !== 'CUSTOMER') return;
    const saved = typeof user.latitude === 'number' && typeof user.longitude === 'number'
      ? { lat: user.latitude, lng: user.longitude }
      : null;
    if (!navigator.geolocation) {
      setMyLocation(saved);
      setLocationNote(saved ? '' : 'Location isn\'t available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMyLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocationNote('');
      },
      () => {
        setMyLocation(saved);
        setLocationNote(saved ? '' : 'Allow location access to see handymen around you.');
      },
      { maximumAge: 60000, timeout: 10000 }
    );
  }, [authReady, user]);

  // Available handymen around the customer, refreshed every 30 seconds.
  useEffect(() => {
    if (!myLocation) return;
    const load = () =>
      api.get('/handymen/nearby', { params: { lat: myLocation.lat, lng: myLocation.lng } })
        .then((response) => setNearby(response.data))
        .catch((error) => console.error('Failed to load nearby handymen:', error));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [myLocation]);

  const mapHandymen: MapHandyman[] = nearby.map((handyman) => ({
    id: handyman.id,
    name: handyman.name,
    latitude: handyman.approximateLocation.latitude,
    longitude: handyman.approximateLocation.longitude,
  }));
  const selected = nearby.find((handyman) => handyman.id === selectedHandyman);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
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

  const activeJobs = jobs.filter((job) => isActiveStatus(job.status));
  const currentJob = activeJobs[0];
  const firstName = user?.name?.split(' ')[0];

  const startRequest = (event: React.FormEvent) => {
    event.preventDefault();
    const text = search.trim();
    router.push(text ? `/customer/create-job?q=${encodeURIComponent(text)}` : '/customer/create-job');
  };

  const jobStatusLine = (job: Job) =>
    job.status === 'PENDING'
      ? job.handyman ? `Waiting for ${job.handyman.name} to accept` : 'Choose a handyman'
      : job.status === 'ACCEPTED'
        ? `${job.handyman?.name || 'Your handyman'} accepted`
        : 'Work in progress';

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Screen nav="customer">
      <BrandBar
        name={user?.name}
        href="/customer/profile"
        right={
          <Link href="/customer/jobs" aria-label="My jobs" className="glass-circle relative">
            <Icon name="jobs" />
            {activeJobs.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary-400 px-1 text-[10px] font-bold text-[#261a00]">{activeJobs.length}</span>
            )}
          </Link>
        }
      />

      <h1 className="mt-6 text-[32px] font-bold leading-[1.1] tracking-tight">
        Welcome Home{firstName ? `, ${firstName}` : ''},<br />Enjoy Services
      </h1>

      <form onSubmit={startRequest} role="search" className="mt-5 flex items-center gap-2 rounded-full border border-white/80 bg-white/70 py-1.5 pl-5 pr-1.5 shadow-glass backdrop-blur">
        <label htmlFor="home-search" className="sr-only">What needs fixing?</label>
        <input
          id="home-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="What needs fixing?"
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] placeholder:text-slate-500 focus:outline-none"
        />
        <button type="submit" aria-label="Start a request" className="grid h-10 w-10 place-items-center rounded-full bg-primary-400 text-[#261a00] hover:bg-primary-300">
          <Icon name="search" />
        </button>
      </form>

      {currentJob && (
        <Link href={`/customer/job?id=${currentJob.id}`} className="glass-card mt-5 block p-4 transition hover:bg-white/60">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-600 opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-mint-600" /></span>
              {statusLabel(currentJob.status)} · {jobStatusLine(currentJob)}
            </p>
            <span className="pill-live">Live</span>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary-400 text-[#261a00]"><Icon name={categoryIcon(currentJob.category)} /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{currentJob.description}</p>
              <p className="text-sm text-slate-600">{categoryLabel(currentJob.category)} · {shortJobId(currentJob.id)}</p>
            </div>
            <Icon name="forward" className="h-5 w-5 text-slate-500" />
          </div>
        </Link>
      )}

      <section className="mt-7">
        <div className="flex items-end justify-between">
          <h2 className="text-xl font-bold">Category</h2>
          <Link href="/customer/create-job" className="text-sm font-semibold text-primary-700">New request</Link>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {CATEGORIES.map((category) => (
            <Link
              key={category.value}
              href={`/customer/create-job?category=${category.value}`}
              className="glass-card flex flex-col items-center gap-2 px-2 py-3.5 text-center transition hover:-translate-y-0.5 hover:bg-white/70"
            >
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white/80 text-ink shadow-sm"><Icon name={category.icon} className="h-6 w-6" /></span>
              <span className="text-xs font-semibold leading-tight">{category.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-7 overflow-hidden rounded-3xl bg-gradient-to-br from-[#121c2a] via-[#17302f] to-[#2b4d43] p-4 text-white shadow-[0_16px_40px_rgba(18,28,42,.28)]">
        <div className="flex items-center justify-between gap-3">
          <div role="tablist" aria-label="Map view" className="flex rounded-full border border-white/15 bg-white/10 p-1 backdrop-blur">
            {([['map', 'Map'], ['live', 'Live'], ['list', 'List']] as const).map(([value, label]) => (
              <button
                key={value}
                role="tab"
                aria-selected={mapView === value}
                onClick={() => setMapView(value)}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${mapView === value ? 'bg-primary-400 text-[#261a00] shadow-amber' : 'text-white/80 hover:text-white'}`}
              >
                {value === 'live' && <i className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-current align-middle" />}
                {label}
              </button>
            ))}
          </div>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80">Radius 10 km</span>
        </div>

        <h2 className="mt-4 text-lg font-bold">Handymen around you</h2>
        <p className="mt-0.5 text-sm text-white/70">
          {locationNote || (nearby.length === 0
            ? 'No available handymen within 10 km right now.'
            : `${nearby.length} available within 10 km`)}
        </p>

        {mapView === 'list' ? (
          <ul className="mt-3 max-h-[300px] space-y-2 overflow-y-auto pr-1">
            {nearby.length === 0 && <li className="rounded-2xl bg-white/10 p-4 text-sm text-white/70">Nobody is available nearby yet. Check again soon.</li>}
            {nearby.map((handyman) => (
              <li key={handyman.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur">
                <Avatar name={handyman.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{handyman.name}</p>
                  <p className="flex items-center gap-1 text-xs text-white/70">
                    <Icon name="star" filled className="h-3.5 w-3.5 text-primary-400" />
                    {handyman.rating && handyman.ratingCount ? `${handyman.rating.toFixed(1)} (${handyman.ratingCount})` : 'New'} · {formatApproxDistance(handyman.distance)}{handyman.topRated ? <span className="ml-1 rounded-full bg-primary-400 px-1.5 py-0.5 text-[10px] font-bold text-[#261a00]">Top rated</span> : null}
                  </p>
                  <p className="truncate text-xs text-white/60">{handyman.serviceCategories.map(categoryLabel).join(', ')}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : myLocation ? (
          <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/10">
            <HandymenMap
              center={myLocation}
              handymen={mapHandymen}
              animate={mapView === 'live'}
              selectedId={selectedHandyman}
              onSelect={setSelectedHandyman}
              height="340px"
              defaultTheme="dark"
            >
              {selected && (
                <div className="absolute inset-x-3 bottom-8 z-[5] flex items-center gap-3 rounded-2xl border border-white/20 bg-[#121c2a]/90 p-3 text-white shadow-lg sm:max-w-sm backdrop-blur">
                  <Avatar name={selected.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{selected.name}</p>
                    <p className="flex items-center gap-1 text-xs text-white/70">
                      <Icon name="star" filled className="h-3.5 w-3.5 text-primary-400" />
                      {selected.rating && selected.ratingCount ? `${selected.rating.toFixed(1)} (${selected.ratingCount})` : 'New'} · {formatApproxDistance(selected.distance)}{selected.topRated ? <span className="ml-1 rounded-full bg-primary-400 px-1.5 py-0.5 text-[10px] font-bold text-[#261a00]">Top rated</span> : null}
                    </p>
                    <p className="truncate text-xs text-white/60">{selected.serviceCategories.map(categoryLabel).join(', ')}</p>
                  </div>
                  <button onClick={() => setSelectedHandyman(null)} aria-label="Close" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10"><Icon name="close" className="h-4 w-4" /></button>
                </div>
              )}
            </HandymenMap>
          </div>
        ) : (
          <div className="mt-3 grid h-[180px] place-items-center rounded-2xl bg-white/10 px-5 text-center text-sm text-white/70">
            {locationNote}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
          <span className="font-semibold text-white/60">Key:</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-primary-400" />Available now</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-mint-200" />Selected</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white" />You</span>
        </div>
        <p className="mt-2 text-xs text-white/50">Icons show approximate areas, not exact locations.</p>
      </section>

      <Link href="/customer/create-job" className="btn-primary mt-6 w-full">
        <Icon name="plus" /> Request a handyman
      </Link>
    </Screen>
  );
}
