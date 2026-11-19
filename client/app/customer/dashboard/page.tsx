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
  handyman?: {
    id: string;
    name: string;
    phone?: string;
  };
  createdAt: string;
}

export default function CustomerDashboard() {
  const router = useRouter();
  const { user, clearAuth } = useAuthStore();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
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
        {error && <p role="alert" className="mb-4 text-red-600">{error} <button onClick={fetchJobs} className="underline">Retry</button></p>}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-3xl font-bold">My Jobs</h2>
          <Link
            href="/customer/create-job"
            className="bg-primary-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-primary-700 transition"
          >
            Create New Job
          </Link>
        </div>

        {jobs.length === 0 ? (
          <div className="bg-white p-8 rounded-lg shadow text-center">
            <p className="text-gray-600 mb-4">No jobs yet</p>
            <Link
              href="/customer/create-job"
              className="text-primary-600 hover:underline"
            >
              Create your first job request
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => (
              <div key={job.id} className="bg-white p-6 rounded-lg shadow">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-xl font-semibold mb-2">{job.description}</h3>
                    <div className="flex gap-4 text-sm text-gray-600">
                      <span>Category: {job.category}</span>
                      <span>Status: {job.status}</span>
                      <span>Price: UGX {(job.finalPrice ?? job.basePrice).toLocaleString()}</span>
                    </div>
                    {job.handyman && (
                      <div className="mt-2">
                        <p className="text-sm">Handyman: {job.handyman.name}</p>
                        {job.handyman.phone && (
                          <a
                            href={`tel:${job.handyman.phone}`}
                            className="text-primary-600 hover:underline"
                          >
                            {job.handyman.phone}
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  <Link
                    href={`/customer/job/${job.id}`}
                    className="bg-primary-600 text-white px-4 py-2 rounded hover:bg-primary-700 transition"
                  >
                    View Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


