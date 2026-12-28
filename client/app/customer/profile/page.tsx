'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { Screen, BrandBar, Avatar, LoadingScreen } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { isActiveStatus } from '@/lib/jobs';

interface Job {
  id: string;
  status: string;
}

// "Profile & Settings" for customers.
export default function CustomerProfilePage() {
  const router = useRouter();
  const { user, authReady, updateUser, clearAuth } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }
    setAddress(user.address || '');
    api.get('/jobs')
      .then((response) => setJobs(response.data))
      .catch(() => setError('Could not load your job history.'))
      .finally(() => setLoading(false));
  }, [authReady, user?.id, user?.role, router]);

  const saveLocation = (useDevice: boolean) => {
    setMessage('');
    setError('');
    const save = async (latitude: number, longitude: number) => {
      setSaving(true);
      try {
        const response = await api.put('/auth/location', { latitude, longitude, address });
        updateUser(response.data);
        setMessage('Your home location is saved. We use it when your device location is off.');
      } catch (err: any) {
        setError(err.response?.data?.error || 'Could not save your location.');
      } finally {
        setSaving(false);
      }
    };
    if (!useDevice) {
      if (user?.latitude == null || user?.longitude == null) {
        setError('Use your current location first, so we know where home is.');
        return;
      }
      void save(user.latitude, user.longitude);
      return;
    }
    if (!navigator.geolocation) {
      setError('Location isn\'t available in this browser.');
      return;
    }
    setSaving(true);
    navigator.geolocation.getCurrentPosition(
      (position) => void save(position.coords.latitude, position.coords.longitude),
      () => {
        setSaving(false);
        setError('We couldn\'t get your location. Allow location access for this site and try again.');
      },
      { timeout: 10000 }
    );
  };

  const signOut = () => {
    clearAuth();
    router.push('/');
  };

  if (loading || !user) return <LoadingScreen />;

  const completed = jobs.filter((job) => job.status === 'COMPLETED').length;
  const active = jobs.filter((job) => isActiveStatus(job.status)).length;
  const myScore = user.customerScore && user.customerScoreCount ? user.customerScore : null;
  const ratingCount = user.customerScoreCount || 0;
  const hasHome = user.latitude != null && user.longitude != null;

  return (
    <Screen nav="customer">
      <BrandBar name={user.name} href="/customer/profile" />

      <section className="glass-card mt-4 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={user.name} size="lg" ring />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{user.name}</h1>
            <p className="text-sm text-slate-600">Homeowner</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            [completed, 'Jobs completed'],
            [active, 'Active requests'],
            [myScore ? `${myScore.toFixed(1)} ★` : 'New', ratingCount ? `From ${ratingCount} rating${ratingCount === 1 ? '' : 's'}` : 'Rating'],
          ].map(([value, label]) => (
            <div key={String(label)} className="rounded-2xl border border-white/70 bg-white/60 px-2 py-3">
              <p className="text-xl font-bold">{value}</p>
              <p className="text-[11px] leading-tight text-slate-600">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {message && <p role="status" className="alert-success mt-4">{message}</p>}
      {error && <p role="alert" className="alert-error mt-4">{error}</p>}

      <section className="glass-card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Home address</h2>
          {hasHome && <span className="pill-live">Saved</span>}
        </div>
        <p className="mt-1 text-sm text-slate-600">Used to show handymen near you when your device location is off.</p>
        <label htmlFor="home-address" className="field-label mt-4">Address</label>
        <input id="home-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, house number, area" className="field" maxLength={300} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => saveLocation(true)} disabled={saving} className="btn-secondary px-3 py-3 text-sm"><Icon name="navigate" className="h-4 w-4" />Use current location</button>
          <button type="button" onClick={() => saveLocation(false)} disabled={saving || !hasHome} className="btn-primary px-3 py-3 text-sm">{saving ? 'Saving…' : 'Save address'}</button>
        </div>
      </section>

      <section className="glass-card mt-4 divide-y divide-white/70 px-5 py-1">
        <div className="flex items-center gap-3 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-200 text-mint-700"><Icon name="mail" className="h-4 w-4" /></span>
          <div className="min-w-0"><p className="text-xs text-slate-500">Email</p><p className="truncate text-sm font-semibold">{user.email}</p></div>
        </div>
        <div className="flex items-center gap-3 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-200 text-mint-700"><Icon name="phone" className="h-4 w-4" /></span>
          <div className="min-w-0"><p className="text-xs text-slate-500">Phone</p><p className="truncate text-sm font-semibold">{user.phone || 'Not added'}</p></div>
        </div>
        <Link href="/customer/jobs" className="flex items-center gap-3 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-100 text-primary-700"><Icon name="jobs" className="h-4 w-4" /></span>
          <span className="flex-1 text-sm font-semibold">My jobs</span>
          <Icon name="forward" className="h-4 w-4 text-slate-500" />
        </Link>
        <Link href="/auth/forgot-password" className="flex items-center gap-3 py-3.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-100 text-primary-700"><Icon name="lock" className="h-4 w-4" /></span>
          <span className="flex-1 text-sm font-semibold">Change password</span>
          <Icon name="forward" className="h-4 w-4 text-slate-500" />
        </Link>
      </section>

      <Link href="/settings" className="glass-card mt-4 flex items-center gap-3 p-5">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-mint-200 text-mint-700"><Icon name="shield" className="h-4 w-4" /></span>
        <span className="flex-1"><span className="block text-sm font-semibold">Settings and privacy</span><span className="block text-xs text-slate-600">Your data, blocked people, delete account</span></span>
        <Icon name="forward" className="h-4 w-4 text-slate-500" />
      </Link>

      <button type="button" onClick={signOut} className="btn-secondary mt-4 w-full text-red-700"><Icon name="logout" />Sign out</button>
    </Screen>
  );
}
