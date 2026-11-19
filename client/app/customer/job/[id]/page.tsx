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

interface Handyman {
  id: string;
  name: string;
  phone?: string;
  bio?: string;
  rating?: number;
  totalJobs: number;
  distance: number;
}

export default function JobDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { user } = useAuthStore();
  const [job, setJob] = useState<Job | null>(null);
  const [handymen, setHandymen] = useState<Handyman[]>([]);
  const [loading, setLoading] = useState(true);
  const [showHandymen, setShowHandymen] = useState(false);
  const [error, setError] = useState('');
  const [trackingError, setTrackingError] = useState('');
  const [locationUpdates, setLocationUpdates] = useState<Array<{ latitude: number; longitude: number; timestamp: string }>>([]);

  const jobId = params.id as string;

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    fetchJob();
    fetchLocationUpdates();

    // Setup socket connection
    const socket = getSocket();
    const join = () => { socket.emit('join-job', jobId); fetchJob(); fetchLocationUpdates(); };
    join();
    socket.on('connect', join);

    socket.on('job-status-changed', (data: Job) => {
      if (data.id === jobId) {
        setJob(data);
      }
    });

    socket.on('location-updated', (data: { latitude: number; longitude: number; jobId: string }) => {
      if (data.jobId !== jobId) return;
      setLocationUpdates(prev => [...prev, { ...data, timestamp: new Date().toISOString() }]);
    });

    return () => {
      socket.off('job-status-changed');
      socket.off('location-updated');
      socket.off('connect', join);
      socket.emit('leave-job', jobId);
    };
  }, [jobId, user, router]);

  const fetchJob = async () => {
    setError('');
    try {
      const response = await api.get(`/jobs/${jobId}`);
      setJob(response.data);
    } catch (error: any) {
      console.error('Failed to fetch job:', error);
      setError(error.response?.status === 404 ? 'This job no longer exists.' : error.response?.status === 403 ? 'You no longer have access to this job.' : 'Unable to load this job. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchHandymen = async () => {
    try {
      const response = await api.get(`/jobs/${jobId}/handymen`);
      setHandymen(response.data);
      setShowHandymen(true);
    } catch (error) {
      console.error('Failed to fetch handymen:', error);
      setError('Unable to load nearby providers. Please try again.');
    }
  };

  const fetchLocationUpdates = async () => {
    try {
      const response = await api.get(`/location/job/${jobId}`);
      setLocationUpdates(response.data);
      setTrackingError('');
    } catch (error) {
      console.error('Failed to fetch location updates:', error);
      setTrackingError('Unable to load tracking history.');
    }
  };

  const action = async (name: string) => {
    setError('');
    try { const response = await api.post(`/jobs/${jobId}/${name}`); setJob(response.data); }
    catch (err: any) { setError(err.response?.data?.error || 'Unable to update job. Please try again.'); }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!job) {
    return <div className="min-h-screen flex flex-col gap-4 items-center justify-center"><p role="alert">{error || 'Job not found'}</p><button onClick={fetchJob} className="text-primary-600 underline">Try again</button></div>;
  }

  const markers = locationUpdates.length > 0
    ? locationUpdates.map(update => ({
        lat: update.latitude,
        lng: update.longitude,
        label: 'H',
      }))
    : [{ lat: job.latitude, lng: job.longitude, label: 'J' }];

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <button
            onClick={() => router.push('/customer/dashboard')}
            className="text-primary-600 hover:text-primary-700"
          >
            ← Back to Dashboard
          </button>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {error && <p role="alert" className="mb-4 text-red-600">{error}</p>}
        {trackingError && <p role="alert" className="mb-4 text-red-600">{trackingError} <button onClick={fetchLocationUpdates} className="underline">Retry tracking</button></p>}
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <div className="bg-white p-6 rounded-lg shadow mb-6">
              <h1 className="text-2xl font-bold mb-4">Job Details</h1>
              <p className="mb-4 text-sm text-gray-600">Payment: cash or mobile money paid directly to the handyman. Arrange payment after confirming the completed work and agreed total.</p>
              <div className="space-y-2">
                <p><strong>Description:</strong> {job.description}</p>
                <p><strong>Category:</strong> {job.category}</p>
                <p><strong>Status:</strong> <span className="capitalize">{job.status.toLowerCase().replace('_', ' ')}</span></p>
                <p><strong>Base Price:</strong> UGX {job.basePrice.toLocaleString()}</p>
                {job.extensionPrice && (
                  <p><strong>Extension Request:</strong> UGX {job.extensionPrice.toLocaleString()}</p>
                )}
                {job.finalPrice && (
                  <p><strong>Final Price:</strong> UGX {job.finalPrice.toLocaleString()}</p>
                )}
                {job.handyman && (
                  <div className="mt-4">
                    <p><strong>Handyman:</strong> {job.handyman.name}</p>
                    {job.handyman.phone && (
                      <a href={`tel:${job.handyman.phone}`} className="text-primary-600 hover:underline">
                        Call: {job.handyman.phone}
                      </a>
                    )}
                  </div>
                )}
              </div>

              {job.status === 'PENDING' && !job.handyman && (
                <button
                  onClick={fetchHandymen}
                  className="mt-4 bg-primary-600 text-white px-6 py-2 rounded-lg hover:bg-primary-700 transition"
                >
                  Find Handymen
                </button>
              )}

              {['PENDING', 'ACCEPTED'].includes(job.status) && <button className="mt-4 ml-3 text-red-600 underline" onClick={() => { if (confirm('Cancel this job?')) action('cancel'); }}>Cancel job</button>}
              {job.status === 'PENDING' && <p className="mt-4 text-sm text-gray-600">Your request is visible to available providers in your category within 10 km. A provider can accept it from their job board.</p>}
              {job.status === 'IN_PROGRESS' && job.extensionPrice && !job.finalPrice && (
                <div className="mt-4">
                  <p className="mb-2">Handyman requested price extension: UGX {job.extensionPrice.toLocaleString()}</p>
                  <button
                    onClick={async () => {
                      try {
                        await action('approve-extension');
                      } catch (error) {
                        console.error('Failed to approve extension:', error);
                      }
                    }}
                    className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
                  >
                    Approve Extension
                  </button>
                  <button onClick={() => action('decline-extension')} className="ml-4 text-red-600 underline">Decline extension</button>
                </div>
              )}
            </div>

            {showHandymen && handymen.length === 0 && <p className="bg-white p-6 rounded-lg shadow">No providers match your request nearby yet. Your job remains open.</p>}
            {showHandymen && handymen.length > 0 && (
              <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-xl font-bold mb-4">Available Handymen</h2>
                <div className="space-y-4">
                  {handymen.map((handyman) => (
                    <div key={handyman.id} className="border p-4 rounded">
                      <h3 className="font-semibold">{handyman.name}</h3>
                      {handyman.bio && <p className="text-sm text-gray-600">{handyman.bio}</p>}
                      <div className="flex justify-between items-center mt-2">
                        <div className="text-sm">
                          <span className="ml-2">Jobs: {handyman.totalJobs}</span>
                          <span className="ml-2">Distance: {handyman.distance.toFixed(1)} km</span>
                        </div>
                        <span className="text-sm text-gray-600">Available in your area</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS' ? (
              <div className="bg-white p-6 rounded-lg shadow mt-6">
                <h2 className="text-xl font-bold mb-4">Live Tracking</h2>
                <Map
                  center={{ lat: job.latitude, lng: job.longitude }}
                  markers={markers}
                  height="300px"
                />
              </div>
            ) : null}
          </div>

          <div>
            {(job.status === 'ACCEPTED' || job.status === 'IN_PROGRESS') && job.handyman ? (
              <Chat jobId={jobId} />
            ) : (
              <div className="bg-white p-6 rounded-lg shadow">
                <p className="text-gray-600">Chat will be available once a handyman accepts the job.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


