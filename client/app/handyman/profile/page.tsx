'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';

const SERVICE_CATEGORIES = [
  'PLUMBING',
  'ELECTRICAL',
  'CARPENTRY',
  'PAINTING',
  'APPLIANCE_REPAIR',
  'TILING',
  'TAILORING',
  'HVAC',
  'GENERAL',
];

export default function HandymanProfilePage() {
  const router = useRouter();
  const { user, updateUser, authReady } = useAuthStore();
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

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-5xl px-5 py-4">
          <button
            onClick={() => router.push('/handyman/dashboard')}
            className="text-sm font-bold text-slate-600 hover:text-primary-700"
          >
            ← Back to Dashboard
          </button>
        </div>
      </nav>

      <div className="mx-auto max-w-3xl px-5 py-8">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-primary-700">Professional profile</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">Your profile</h1>
        <p className="mt-2 text-sm text-slate-500">Help nearby customers understand what you do and where you work.</p>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded mb-4">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 md:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="mb-2 block text-sm font-bold text-slate-700">Full name</label>
              <input
                type="text"
                id="name"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="phone" className="mb-2 block text-sm font-bold text-slate-700">Phone</label>
              <input
                type="tel"
                id="phone"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="bio" className="mb-2 block text-sm font-bold text-slate-700">
              Bio
            </label>
            <textarea
              id="bio"
              rows={4}
              value={formData.bio}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              maxLength={1000}
              className="w-full rounded-lg border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
              placeholder="Tell customers about your skills and experience..."
            />
          </div>

          <div>
            <label className="mb-3 block text-sm font-bold text-slate-700">
              Service Categories
            </label>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SERVICE_CATEGORIES.map((category) => (
                <label key={category} className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm font-semibold transition ${formData.serviceCategories.includes(category) ? 'border-primary-300 bg-orange-50 text-primary-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  <input
                    type="checkbox"
                    checked={formData.serviceCategories.includes(category)}
                    onChange={() => toggleCategory(category)}
                    className="accent-primary-600"
                  />
                  <span className="capitalize">{category.toLowerCase().replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="flex items-center justify-between rounded-xl bg-teal-50 p-4">
              <input
                type="checkbox"
                checked={formData.isAvailable}
                onChange={(e) => setFormData({ ...formData, isAvailable: e.target.checked })}
                className="h-5 w-5 accent-teal-700"
              />
              <span className="mr-auto ml-3"><strong className="block text-sm font-extrabold text-slate-900">Available for new jobs</strong><span className="text-xs text-slate-600">Show me relevant nearby requests</span></span>
            </label>
          </div>

          <div>
            <label htmlFor="address" className="mb-2 block text-sm font-bold text-slate-700">
              Address
            </label>
            <input
              type="text"
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-4 py-3 focus:border-primary-500 focus:outline-none"
              placeholder="Your address"
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(['latitude', 'longitude'] as const).map((field) => (
                <label key={field} className="text-xs font-bold capitalize text-slate-600">
                  {field}
                  <input
                    type="number"
                    step="any"
                    value={formData[field] ?? ''}
                    onChange={(e) => {
                      const value = e.target.value.trim() === '' ? null : Number(e.target.value);
                      setFormData((prev) => ({ ...prev, [field]: Number.isFinite(value) ? value : null }));
                    }}
                    placeholder={field === 'latitude' ? 'e.g. 37.7749' : 'e.g. -122.4194'}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-primary-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Customers within 10 km of this location can find you. It is filled in automatically when location access is allowed.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-primary-600 py-3.5 font-extrabold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {loading ? 'Updating...' : 'Update Profile'}
          </button>
        </form>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 md:p-7">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-xl font-black">Your reviews</h2>
            {reviewSummary && reviewSummary.ratingCount > 0 && (
              <p className="text-sm font-bold text-slate-600">
                <span className="text-amber-500">★</span> {reviewSummary.rating.toFixed(1)} · {reviewSummary.ratingCount} review{reviewSummary.ratingCount === 1 ? '' : 's'}
              </p>
            )}
          </div>
          {!reviewSummary || reviewSummary.reviews.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No reviews yet. Customers can rate you after a job is completed.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {reviewSummary.reviews.map((item) => (
                <li key={item.id} className="border-t border-slate-100 pt-4 first:border-0 first:pt-0">
                  <p className="text-amber-500" aria-label={`${item.customerRating} out of 5 stars`}>
                    {'★'.repeat(item.customerRating)}<span className="text-slate-300">{'★'.repeat(5 - item.customerRating)}</span>
                  </p>
                  {item.customerReview && <p className="mt-1 text-sm text-slate-700">{item.customerReview}</p>}
                  <p className="mt-1 text-xs text-slate-400">
                    {item.customerName} · {item.category.toLowerCase().replace('_', ' ')} · {new Date(item.ratedAt).toLocaleDateString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}


