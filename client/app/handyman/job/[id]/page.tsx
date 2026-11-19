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
  const [loadError, setLoadError] = useState('');
  const [trackingError, setTrackingError] = useState('');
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
    const join = () => { socket.emit('join-job', jobId); fetchJob(); };
    join();
    socket.on('connect', join);

    socket.on('job-status-changed', (data: Job) => {
      if (data.id === jobId) {
        setJob(data);
      }
    });

    return () => {
      socket.off('job-status-changed');
      socket.emit('leave-job', jobId);
      socket.off('connect', join);
    };
  }, [jobId, user, router]);

  const fetchJob = async () => {
    setLoadError('');
    try {
      const response = await api.get(`/jobs/${jobId}`);
      setJob(response.data);
    } catch (error: any) {
      console.error('Failed to fetch job:', error);
      setLoadError(error.response?.status === 404 ? 'This job no longer exists.' : error.response?.status === 403 ? 'You no longer have access to this job.' : 'Unable to load this job. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const acceptJob = async () => {
    try {
      await api.post(`/jobs/${jobId}/accept`);
      fetchJob();
      
      getSocket().emit('join-job', jobId);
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

  useEffect(() => {
    if (!job || job.handyman?.id !== user?.id || !['ACCEPTED', 'IN_PROGRESS'].includes(job.status)) return;
    if (!navigator.geolocation) { setTrackingError('Location tracking is unavailable in this browser.'); return; }
    let active = true;
    const update = () => navigator.geolocation.getCurrentPosition(async position => {
      if (!active) return;
      try {
        await api.post('/location/job/' + jobId + '/update', { latitude: position.coords.latitude, longitude: position.coords.longitude });
        if (active) setTrackingError('');
      } catch { if (active) setTrackingError('Location could not be shared. Retrying automatically.'); }
    }, () => { if (active) setTrackingError('Allow location access to share your live position.'); });
    update();
    const timer = setInterval(update, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [job?.status, job?.handyman?.id, user?.id, jobId]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!job) {
    return <div className="min-h-screen flex flex-col gap-4 items-center justify-center"><p role="alert">{loadError || 'Job not found'}</p><button onClick={fetchJob} className="text-primary-600 underline">Try again</button></div>;
  }

  const isMyJob = job.handyman?.id === user?.id;

  return (
    <div className="min-h-screen bg-gray-50">
      {loadError && <div role="alert" className="p-4 bg-red-50 text-red-700">{loadError} <button onClick={fetchJob} className="underline">Try again</button></div>}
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
                <p><strong>Base Price:</strong> UGX {job.basePrice.toLocaleString()}</p>
                {job.extensionPrice && (
                  <p><strong>Extension Request:</strong> UGX {job.extensionPrice.toLocaleString()}</p>
                )}
                {job.finalPrice && (
                  <p><strong>Final Price:</strong> UGX {job.finalPrice.toLocaleString()}</p>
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
                {trackingError && <p role="status" className="text-amber-700">{trackingError}</p>}
                {job.status === 'ACCEPTED' && isMyJob && <button onClick={rejectJob} className="text-red-600 underline">Release job</button>}
                {job.status === 'PENDING' && !isMyJob && (
                  <>
                    <button
                      onClick={acceptJob}
                      className="w-full bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700 transition"
                    >
                      Accept Job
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
                    {!job.extensionPrice && !job.finalPrice && <div className="border-t pt-4 mt-4">
                      <label className="block text-sm font-medium mb-2">Request Price Extension</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="1"
                          step="1"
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
                    </div>}
                    {!!job.extensionPrice && !job.finalPrice && <p className="text-amber-700">Waiting for the customer to approve or decline the additional cost.</p>}
                    <button
                      onClick={completeJob}
                      disabled={!!job.extensionPrice && !job.finalPrice}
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


