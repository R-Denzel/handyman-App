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
  'HVAC',
  'GENERAL',
];

export default function HandymanProfilePage() {
  const router = useRouter();
  const { user, updateUser } = useAuthStore();
  const [formData, setFormData] = useState({
    bio: user?.bio || '',
    serviceCategories: user?.serviceCategories || [],
    isAvailable: user?.isAvailable ?? true,
    latitude: user?.latitude || 0,
    longitude: user?.longitude || 0,
    address: user?.address || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [locationConfirmed, setLocationConfirmed] = useState(user?.latitude != null && user?.longitude != null);

  useEffect(() => {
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
          setLocationConfirmed(true);
        },
        (error) => {
          console.error('Geolocation error:', error);
          setError('Allow location access or enter and confirm your service coordinates below.');
        }
      );
    }
  }, [user, router]);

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
    if (!locationConfirmed || formData.serviceCategories.length === 0) {
      setError('Choose at least one service category and confirm your location.');
      return;
    }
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
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <button
            onClick={() => router.push('/handyman/dashboard')}
            className="text-primary-600 hover:text-primary-700"
          >
            ← Back to Dashboard
          </button>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <h1 className="text-3xl font-bold mb-6">Edit Profile</h1>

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

        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow space-y-6">
          <div>
            <label htmlFor="bio" className="block text-sm font-medium text-gray-700 mb-2">
              Bio
            </label>
            <textarea
              id="bio"
              rows={4}
              value={formData.bio}
              onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="Tell customers about your skills and experience..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Service Categories
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SERVICE_CATEGORIES.map((category) => (
                <label key={category} className="flex items-center">
                  <input
                    type="checkbox"
                    checked={formData.serviceCategories.includes(category)}
                    onChange={() => toggleCategory(category)}
                    className="mr-2"
                  />
                  <span className="capitalize">{category.toLowerCase().replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={formData.isAvailable}
                onChange={(e) => setFormData({ ...formData, isAvailable: e.target.checked })}
                className="mr-2"
              />
              <span>Available for new jobs</span>
            </label>
          </div>

          <div>
            <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-2">
              Address
            </label>
            <input
              type="text"
              id="address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="Your address"
            />
            <p className="text-sm text-gray-500 mt-1">
              Location: {formData.latitude.toFixed(6)}, {formData.longitude.toFixed(6)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label>Latitude<input type="number" required min={-90} max={90} step="any" value={formData.latitude} onChange={e => { setFormData({ ...formData, latitude: Number(e.target.value) }); setLocationConfirmed(false); }} className="w-full border rounded p-2" /></label>
              <label>Longitude<input type="number" required min={-180} max={180} step="any" value={formData.longitude} onChange={e => { setFormData({ ...formData, longitude: Number(e.target.value) }); setLocationConfirmed(false); }} className="w-full border rounded p-2" /></label>
            </div>
            <button type="button" onClick={() => setLocationConfirmed(true)} className="mt-2 text-primary-600 underline">Confirm this service location</button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary-600 text-white py-3 rounded-lg font-semibold hover:bg-primary-700 transition disabled:opacity-50"
          >
            {loading ? 'Updating...' : 'Update Profile'}
          </button>
        </form>
      </div>
    </div>
  );
}


