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
  const [selectedHandyman, setSelectedHandyman] = useState<string | null>(null);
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
    socket.emit('join-job', jobId);

    socket.on('job-status-changed', (data: Job) => {
      if (data.id === jobId) {
        setJob(data);
      }
    });

    socket.on('location-updated', (data: { latitude: number; longitude: number }) => {
      setLocationUpdates(prev => [...prev, { ...data, timestamp: new Date().toISOString() }]);
    });

    return () => {
      socket.off('job-status-changed');
      socket.off('location-updated');
      socket.emit('leave-job', jobId);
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

  const fetchHandymen = async () => {
    try {
      const response = await api.get(`/jobs/${jobId}/handymen`);
      setHandymen(response.data);
      setShowHandymen(true);
    } catch (error) {
      console.error('Failed to fetch handymen:', error);
    }
  };

  const fetchLocationUpdates = async () => {
    try {
      const response = await api.get(`/location/job/${jobId}`);
      setLocationUpdates(response.data);
    } catch (error) {
      console.error('Failed to fetch location updates:', error);
    }
  };

  const selectHandyman = async (handymanId: string) => {
    setSelectedHandyman(handymanId);
    // In a real app, you'd send a notification/request to the handyman
    // For now, we'll just show a message
    alert(`Request sent to handyman. They will be notified.`);
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!job) {
    return <div className="min-h-screen flex items-center justify-center">Job not found</div>;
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

              {job.status === 'ACCEPTED' && job.extensionPrice && !job.finalPrice && (
                <div className="mt-4">
                  <p className="mb-2">Handyman requested price extension: ${job.extensionPrice}</p>
                  <button
                    onClick={async () => {
                      try {
                        await api.post(`/jobs/${jobId}/approve-extension`);
                        fetchJob();
                      } catch (error) {
                        console.error('Failed to approve extension:', error);
                      }
                    }}
                    className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
                  >
                    Approve Extension
                  </button>
                </div>
              )}
            </div>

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
                          {handyman.rating && <span>⭐ {handyman.rating.toFixed(1)}</span>}
                          <span className="ml-2">Jobs: {handyman.totalJobs}</span>
                          <span className="ml-2">Distance: {handyman.distance.toFixed(1)} km</span>
                        </div>
                        <button
                          onClick={() => selectHandyman(handyman.id)}
                          className="bg-primary-600 text-white px-4 py-2 rounded hover:bg-primary-700 transition"
                        >
                          Select
                        </button>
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


