'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getSocket } from '@/lib/socket';
import Map from '@/components/Map';
import Chat from '@/components/Chat';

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
}

export default function HandymanJobDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuthStore();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [locationInterval, setLocationInterval] = useState<NodeJS.Timeout | null>(null);
  const [extensionPrice, setExtensionPrice] = useState('');

  const jobId = params.id as string;

  useEffect(() => {
    if (!user || user.role !== 'HANDYMAN') {
      router.push('/auth/login');
      return;
    }

    fetchJob();

    // Setup socket connection
    const socket = getSocket();
    socket.emit('join-job', jobId);

    socket.on('job-status-changed', (data: Job) => {
      if (data.id === jobId) {
        setJob(data);
      }
    });

    return () => {
      socket.off('job-status-changed');
      socket.emit('leave-job', jobId);
      if (locationInterval) {
        clearInterval(locationInterval);
      }
    };
  }, [jobId, user, router]);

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
    try {
      await api.post(`/jobs/${jobId}/accept`);
      fetchJob();
      
      // Start location tracking
      startLocationTracking();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to accept job');
    }
  };

  const rejectJob = async () => {
    if (!confirm('Are you sure you want to reject this job?')) return;

    try {
      await api.post(`/jobs/${jobId}/reject`);
      router.push('/handyman/dashboard');
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to reject job');
    }
  };

  const startJob = async () => {
    try {
      await api.post(`/jobs/${jobId}/start`);
      fetchJob();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to start job');
    }
  };

  const completeJob = async () => {
    if (!confirm('Mark this job as completed?')) return;

    try {
      await api.post(`/jobs/${jobId}/complete`);
      fetchJob();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to complete job');
    }
  };

  const requestExtension = async () => {
    const price = parseFloat(extensionPrice);
    if (isNaN(price) || price <= 0) {
      alert('Please enter a valid extension price');
      return;
    }

    try {
      await api.post(`/jobs/${jobId}/request-extension`, { extensionPrice: price });
      setExtensionPrice('');
      fetchJob();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to request extension');
    }
  };

  const startLocationTracking = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    const interval = setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            await api.post(`/location/job/${jobId}/update`, {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            });

            // Emit to socket
            const socket = getSocket();
            socket.emit('location-update', {
              jobId,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            });
          } catch (error) {
            console.error('Failed to update location:', error);
          }
        },
        (error) => {
          console.error('Geolocation error:', error);
        }
      );
    }, 10000); // Update every 10 seconds

    setLocationInterval(interval);
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!job) {
    return <div className="min-h-screen flex items-center justify-center">Job not found</div>;
  }

  const isMyJob = job.handyman?.id === user?.id;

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

      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <div className="bg-white p-6 rounded-lg shadow mb-6">
              <h1 className="text-2xl font-bold mb-4">Job Details</h1>
              <div className="space-y-2">
                <p><strong>Description:</strong> {job.description}</p>
                <p><strong>Category:</strong> {job.category}</p>
                <p><strong>Status:</strong> <span className="capitalize">{job.status.toLowerCase().replace('_', ' ')}</span></p>
                <p><strong>Base Price:</strong> ${job.basePrice}</p>
                {job.extensionPrice && (
                  <p><strong>Extension Request:</strong> ${job.extensionPrice}</p>
                )}
                {job.finalPrice && (
                  <p><strong>Final Price:</strong> ${job.finalPrice}</p>
                )}
                <div className="mt-4">
                  <p><strong>Customer:</strong> {job.customer.name}</p>
                  {job.customer.phone && (
                    <a href={`tel:${job.customer.phone}`} className="text-primary-600 hover:underline">
                      Call: {job.customer.phone}
                    </a>
                  )}
                </div>
                <p className="mt-2"><strong>Location:</strong> {job.address || `${job.latitude}, ${job.longitude}`}</p>
              </div>

              <div className="mt-6 space-y-2">
                {job.status === 'PENDING' && !isMyJob && (
                  <>
                    <button
                      onClick={acceptJob}
                      className="w-full bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 transition"
                    >
                      Accept Job
                    </button>
                    <button
                      onClick={rejectJob}
                      className="w-full bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 transition"
                    >
                      Reject Job
                    </button>
                  </>
                )}

                {job.status === 'ACCEPTED' && isMyJob && (
                  <button
                    onClick={startJob}
                    className="w-full bg-primary-600 text-white px-6 py-2 rounded-lg hover:bg-primary-700 transition"
                  >
                    Start Job
                  </button>
                )}

                {job.status === 'IN_PROGRESS' && isMyJob && (
                  <>
                    <div className="border-t pt-4 mt-4">
                      <label className="block text-sm font-medium mb-2">Request Price Extension</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={extensionPrice}
                          onChange={(e) => setExtensionPrice(e.target.value)}
                          placeholder="Additional amount"
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg"
                        />
                        <button
                          onClick={requestExtension}
                          className="bg-yellow-600 text-white px-4 py-2 rounded-lg hover:bg-yellow-700 transition"
                        >
                          Request
                        </button>
                      </div>
                    </div>
                    <button
                      onClick={completeJob}
                      className="w-full bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 transition mt-4"
                    >
                      Complete Job
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow">
              <h2 className="text-xl font-bold mb-4">Location</h2>
              <Map
                center={{ lat: job.latitude, lng: job.longitude }}
                markers={[{ lat: job.latitude, lng: job.longitude, label: 'J' }]}
                height="300px"
              />
            </div>
          </div>

          <div>
            {isMyJob && (job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS') ? (
              <Chat jobId={jobId} />
            ) : (
              <div className="bg-white p-6 rounded-lg shadow">
                <p className="text-gray-600">Chat will be available once you accept the job.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


