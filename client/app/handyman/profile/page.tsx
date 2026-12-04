'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { Screen, BrandBar, Avatar, Stars } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { CATEGORIES, categoryLabel, formatDate } from '@/lib/jobs';

export default function HandymanProfilePage() {
  const router = useRouter();
  const { user, updateUser, authReady, clearAuth } = useAuthStore();
  const [formData, setFormData] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    bio: user?.bio || '',
    serviceCategories: user?.serviceCategories || [],
    isAvailable: user?.isAvailable ?? true,
    latitude: user?.latitude ?? null,
    longitude: user?.longitude ?? null,
    address: user?.address || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reviewSummary, setReviewSummary] = useState<{
    rating: number;
    ratingCount: number;
    reviews: Array<{ id: string; category: string; customerRating: number; customerReview: string | null; ratedAt: string; customerName: string }>;
  } | null>(null);

  useEffect(() => {
    if (!user?.id || user.role !== 'HANDYMAN') return;
    api.get(`/handymen/${user.id}`)
      .then((response) => setReviewSummary(response.data))
      .catch((err) => console.error('Failed to load reviews:', err));
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'HANDYMAN') {
      router.push('/auth/login');
      return;
    }

    // Get current location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setFormData(prev => ({
            ...prev,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }));
        },
        (error) => {
          console.error('Geolocation error:', error);
        }
      );
    }
  }, [authReady, user?.id, router]);

  useEffect(() => {
    if (!user) return;
    setFormData((previous) => ({
      ...previous,
      name: user.name,
      phone: user.phone || '',
      bio: user.bio || '',
      serviceCategories: user.serviceCategories || [],
      isAvailable: user.isAvailable ?? true,
      // Keep a freshly detected location if the saved profile has none yet;
      // otherwise the auth refresh would wipe the geolocation result.
      latitude: user.latitude ?? previous.latitude,
      longitude: user.longitude ?? previous.longitude,
      address: user.address || '',
    }));
  }, [user]);

  const toggleCategory = (category: string) => {
    setFormData(prev => ({
      ...prev,
      serviceCategories: prev.serviceCategories.includes(category)
        ? prev.serviceCategories.filter(c => c !== category)
        : [...prev.serviceCategories, category],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const response = await api.put(`/handymen/${user?.id}`, formData);
      updateUser(response.data);
      setSuccess('Profile updated successfully');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Location isn\'t available in this browser. Enter your coordinates instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setFormData((prev) => ({ ...prev, latitude: position.coords.latitude, longitude: position.coords.longitude })),
      () => setError('We couldn\'t get your location. Allow location access, or enter your coordinates.'),
      { timeout: 10000 }
    );
  };

  const signOut = () => {
    clearAuth();
    router.push('/');
  };

  const hasLocation = formData.latitude != null && formData.longitude != null;

  return (
    <Screen nav="handyman">
      <BrandBar name={user?.name} href="/handyman/profile" />

      <section className="glass-card mt-4 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={formData.name || user?.name} size="lg" ring />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{formData.name || 'Your profile'}</h1>
            <p className="text-sm text-slate-600">Handyman · {formData.serviceCategories.length ? formData.serviceCategories.map(categoryLabel).join(', ') : 'no services yet'}</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            [reviewSummary && reviewSummary.ratingCount > 0 ? reviewSummary.rating.toFixed(1) : 'New', 'Rating'],
            [reviewSummary?.ratingCount ?? 0, 'Reviews'],
            [user?.totalJobs ?? 0, 'Jobs done'],
          ].map(([value, label]) => (
            <div key={String(label)} className="rounded-2xl border border-white/70 bg-white/60 px-2 py-3">
              <p className="text-xl font-bold">{value}</p>
              <p className="text-[11px] text-slate-600">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {error && <div role="alert" className="alert-error mt-4">{error}</div>}
      {success && <div role="status" className="alert-success mt-4">{success}</div>}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <section className="glass-card space-y-4 p-5">
          <h2 className="font-bold">About you</h2>
          <div>
            <label htmlFor="name" className="field-label">Full name</label>
            <input type="text" id="name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="phone" className="field-label">Phone</label>
            <input type="tel" id="phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="field" />
          </div>
          <div>
            <label htmlFor="bio" className="field-label">Bio</label>
            <textarea id="bio" rows={4} value={formData.bio} onChange={(e) => setFormData({ ...formData, bio: e.target.value })} maxLength={1000}
              className="field resize-none" placeholder="Tell customers about your skills and experience…" />
          </div>
        </section>

        <section className="glass-card p-5">
          <h2 className="font-bold">Services you offer</h2>
          <p className="text-sm text-slate-600">You only see requests for these services.</p>
          <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Service categories">
            {CATEGORIES.map((category) => {
              const checked = formData.serviceCategories.includes(category.value);
              return (
                <button key={category.value} type="button" aria-pressed={checked} onClick={() => toggleCategory(category.value)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-semibold transition ${checked ? 'border-primary-400 bg-primary-400 text-[#261a00] shadow-amber' : 'border-white/80 bg-white/60 text-slate-700 hover:bg-white'}`}>
                  <Icon name={category.icon} className="h-6 w-6" />
                  {category.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="glass-card p-5">
          <label className="flex items-center justify-between gap-3">
            <span><strong className="block font-bold">Available for new jobs</strong><span className="text-sm text-slate-600">Show me relevant nearby requests</span></span>
            <input type="checkbox" checked={formData.isAvailable} onChange={(e) => setFormData({ ...formData, isAvailable: e.target.checked })} className="peer sr-only" />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-primary-400 peer-focus-visible:ring-4 peer-focus-visible:ring-primary-200 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:after:left-6" />
          </label>
        </section>

        <section className="glass-card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Where you work</h2>
            {hasLocation ? <span className="pill-live">Location set</span> : <span className="rounded-full bg-primary-100 px-2.5 py-1 text-xs font-bold text-primary-800">Needed</span>}
          </div>
          <p className="text-sm text-slate-600">Customers within 10 km of this point can find you. They only see an approximate area.</p>
          <button type="button" onClick={useCurrentLocation} className="btn-secondary w-full py-3 text-sm"><Icon name="navigate" className="h-4 w-4" />Use my current location</button>
          <div>
            <label htmlFor="address" className="field-label">Address</label>
            <input type="text" id="address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="field" placeholder="Your base area" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(['latitude', 'longitude'] as const).map((field) => (
              <label key={field} className="text-xs font-semibold capitalize text-slate-600">
                {field}
                <input
                  type="number"
                  step="any"
                  value={formData[field] ?? ''}
                  onChange={(e) => {
                    const value = e.target.value.trim() === '' ? null : Number(e.target.value);
                    setFormData((prev) => ({ ...prev, [field]: Number.isFinite(value) ? value : null }));
                  }}
                  placeholder={field === 'latitude' ? 'e.g. 0.3476' : 'e.g. 32.5825'}
                  className="field mt-1 py-2.5 text-sm"
                />
              </label>
            ))}
          </div>
        </section>

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Saving…' : 'Save profile'}
        </button>
      </form>

      <section className="glass-card mt-6 p-5">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-bold">Your reviews</h2>
          {reviewSummary && reviewSummary.ratingCount > 0 && (
            <p className="flex items-center gap-1 text-sm font-semibold text-slate-700">
              <Icon name="star" filled className="h-4 w-4 text-primary-400" /> {reviewSummary.rating.toFixed(1)} · {reviewSummary.ratingCount} review{reviewSummary.ratingCount === 1 ? '' : 's'}
            </p>
          )}
        </div>
        {!reviewSummary || reviewSummary.reviews.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No reviews yet. Customers can rate you after a job is completed.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {reviewSummary.reviews.map((item) => (
              <li key={item.id} className="rounded-2xl border border-white/70 bg-white/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <Stars value={item.customerRating} />
                  <span className="text-xs text-slate-500">{formatDate(item.ratedAt)}</span>
                </div>
                {item.customerReview && <p className="mt-1.5 text-sm text-slate-700">&ldquo;{item.customerReview}&rdquo;</p>}
                <p className="mt-1 text-xs text-slate-500">{item.customerName} · {categoryLabel(item.category)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" onClick={signOut} className="btn-secondary mt-4 w-full text-red-700"><Icon name="logout" />Sign out</button>
    </Screen>
  );
}
