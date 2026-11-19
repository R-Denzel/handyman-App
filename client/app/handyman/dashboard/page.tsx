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
  customer: {
    id: string;
    name: string;
    phone?: string;
  };
  handyman?: { id: string; name: string };
  createdAt: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
}

export default function HandymanDashboard() {
  const router = useRouter();
  const { user, clearAuth } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'HANDYMAN') {
      router.push('/auth/login');
      return;
    }

    fetchJobs();
    const socket = getSocket();
    socket.on('jobs-changed', fetchJobs);
    socket.on('connect', fetchJobs);
    return () => { socket.off('jobs-changed', fetchJobs); socket.off('connect', fetchJobs); };
  }, [user, router]);

  const fetchJobs = async () => {
    try {
      const response = await api.get('/jobs');
      setJobs(response.data);
      setError('');
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
      setError('Unable to load jobs. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuth();
    router.push('/');
  };

  const myJobs = jobs.filter(job => job.handyman?.id === user?.id);
  const availableJobs = jobs.filter(job => job.status === 'PENDING' && !job.handyman);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-primary-600">Handy Man</h1>
          <div className="flex gap-4 items-center">
            <span className="text-gray-700">Hello, {user?.name}</span>
            <Link
              href="/handyman/profile"
              className="text-primary-600 hover:text-primary-700"
            >
              Profile
            </Link>
            <button
              onClick={handleLogout}
              className="text-red-600 hover:text-red-700"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8">
        <h2 className="text-3xl font-bold mb-6">Dashboard</h2>
        {error && <div role="alert" className="mb-4 text-red-600">{error} <button onClick={fetchJobs} className="underline">Retry</button></div>}
        {(!user?.serviceCategories?.length || user?.latitude == null || user?.longitude == null) && <p className="mb-4">Complete your <Link href="/handyman/profile" className="text-primary-600 underline">service categories and location</Link> to find jobs within 10 km.</p>}

        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-2xl font-semibold mb-4">Available Jobs</h3>
            {availableJobs.length === 0 ? (
              <div className="bg-white p-6 rounded-lg shadow">
                <p className="text-gray-600">{user?.isAvailable === false ? 'You are unavailable for new jobs. Enable availability in your profile to see matching requests.' : 'No open requests match your service categories within 10 km.'}</p>
                <p className="mt-2 text-sm text-gray-600">Your categories: {user?.serviceCategories?.map(category => category.replaceAll('_', ' ')).join(', ') || 'None selected'}.</p>
                <Link href="/handyman/profile" className="mt-2 inline-block text-primary-600 underline">Update categories, availability, or location</Link>
              </div>
            ) : (
              <div className="space-y-4">
                {availableJobs.map((job) => (
                  <div key={job.id} className="bg-white p-6 rounded-lg shadow">
                    <h4 className="text-lg font-semibold mb-2">{job.description}</h4>
                    <div className="flex gap-4 text-sm text-gray-600 mb-4">
                      <span>Category: {job.category}</span>
                      <span>Price: UGX {job.basePrice.toLocaleString()}</span>
                    </div>
                    <Link
                      href={`/handyman/job/${job.id}`}
                      className="bg-primary-600 text-white px-4 py-2 rounded hover:bg-primary-700 transition inline-block"
                    >
                      View Details
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-2xl font-semibold mb-4">My Jobs</h3>
            {myJobs.length === 0 ? (
              <div className="bg-white p-6 rounded-lg shadow">
                <p className="text-gray-600">No jobs yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {myJobs.map((job) => (
                  <div key={job.id} className="bg-white p-6 rounded-lg shadow">
                    <h4 className="text-lg font-semibold mb-2">{job.description}</h4>
                    <div className="flex gap-4 text-sm text-gray-600 mb-2">
                      <span>Category: {job.category}</span>
                      <span className="capitalize">Status: {job.status.toLowerCase().replace('_', ' ')}</span>
                    </div>
                    <p className="text-sm text-gray-600 mb-4">
                      Customer: {job.customer.name}
                    </p>
                    <Link
                      href={`/handyman/job/${job.id}`}
                      className="bg-primary-600 text-white px-4 py-2 rounded hover:bg-primary-700 transition inline-block"
                    >
                      View Details
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
