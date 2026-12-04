'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import Map from '@/components/Map';

export default function CreateJobPage() {
  const router = useRouter();
  const { user, authReady } = useAuthStore();
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationInputs, setLocationInputs] = useState({ latitude: '', longitude: '' });
  const [locationError, setLocationError] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<any>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    const savedLocation = user?.latitude !== undefined && user.longitude !== undefined
      ? { lat: user.latitude, lng: user.longitude }
      : null;

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const currentLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setLocation(currentLocation);
          setLocationInputs({ latitude: String(currentLocation.lat), longitude: String(currentLocation.lng) });
          setLocationError('');
        },
        () => {
          setLocation(savedLocation);
          if (savedLocation) {
            setLocationInputs({ latitude: String(savedLocation.lat), longitude: String(savedLocation.lng) });
          }
          setLocationError('Location access was unavailable. Enter your job coordinates below.');
        }
      );
    } else {
      setLocation(savedLocation);
      if (savedLocation) {
        setLocationInputs({ latitude: String(savedLocation.lat), longitude: String(savedLocation.lng) });
      }
      setLocationError('This browser does not support location detection. Enter your job coordinates below.');
    }
  }, [authReady, user, router]);

  const updateLocationInputs = (field: 'latitude' | 'longitude', value: string) => {
    const nextInputs = { ...locationInputs, [field]: value };
    setLocationInputs(nextInputs);
    const lat = Number(nextInputs.latitude);
    const lng = Number(nextInputs.longitude);
    if (
      nextInputs.latitude.trim() &&
      nextInputs.longitude.trim() &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      setLocation({ lat, lng });
      setLocationError('');
    } else {
      setLocation(null);
      if (nextInputs.latitude.trim() && nextInputs.longitude.trim()) {
        setLocationError('Enter a valid latitude (-90 to 90) and longitude (-180 to 180).');
      }
    }
  };

  const startRecording = async () => {
    try {
      // Use Web Speech API for speech-to-text (browser built-in)
      if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        const recognition = new SpeechRecognition();
        
        recognition.continuous = false;
        recognition.interimResults = false;
        
        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setDescription(prev => prev + (prev ? ' ' : '') + transcript);
        };
        
        recognition.onerror = (event: any) => {
          console.error('Speech recognition error:', event.error);
          setError('Speech recognition failed. Please try typing instead.');
        };
        
        recognition.onend = () => {
          setRecording(false);
        };
        
        recognition.start();
        setRecording(true);
        setMediaRecorder(recognition);
      } else {
        // Fallback: Show message that speech recognition is not available
        setError('Speech recognition is not available in your browser. Please type your description.');
      }
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setError('Could not access microphone. Please type your description instead.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && recording) {
      if (mediaRecorder.stop) {
        mediaRecorder.stop();
      } else if (mediaRecorder.abort) {
        mediaRecorder.abort();
      }
      setRecording(false);
      setMediaRecorder(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!description.trim()) {
      setError('Please describe the problem');
      return;
    }

    if (!location) {
      setError('Please select a location');
      return;
    }

    setLoading(true);

    try {
      const response = await api.post('/jobs', {
        description,
        latitude: location.lat,
        longitude: location.lng,
        address,
      });

      router.push(`/customer/job/${response.data.id}`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create job');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <button onClick={() => router.back()} className="flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-primary-700">← Back</button>
          <Link href="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary-600 text-sm font-black text-white">H</div>
            <span className="font-black">Handy</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8">
        <div className="mb-7">
          <p className="text-sm font-bold text-primary-600">New service request</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">What needs fixing?</h1>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 md:p-7">
          <div>
            <label htmlFor="description" className="mb-2 block text-sm font-extrabold text-slate-800">
              Describe the Problem
            </label>
            <textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="Describe what needs to be fixed..."
            />
            <div className="mt-2">
              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                className={`px-4 py-2 rounded ${
                  recording
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {recording ? '⏹ Stop Recording' : '🎤 Voice Record'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Location
            </label>
            {location ? (
              <Map
                center={location}
                onLocationSelect={(loc) => {
                  setLocation(loc);
                  setLocationInputs({ latitude: String(loc.lat), longitude: String(loc.lng) });
                }}
                height="300px"
              />
            ) : (
              <div className="grid h-40 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm text-slate-500">
                Enter valid coordinates below to preview the job location.
              </div>
            )}
            <input
              type="text"
              placeholder="Address (optional)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-2 w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-600">
                Latitude
                <input
                  type="number"
                  step="any"
                  value={locationInputs.latitude}
                  onChange={(event) => updateLocationInputs('latitude', event.target.value)}
                  placeholder="e.g. 37.7749"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-primary-500 focus:outline-none"
                />
              </label>
              <label className="text-xs font-bold text-slate-600">
                Longitude
                <input
                  type="number"
                  step="any"
                  value={locationInputs.longitude}
                  onChange={(event) => updateLocationInputs('longitude', event.target.value)}
                  placeholder="e.g. -122.4194"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-primary-500 focus:outline-none"
                />
              </label>
            </div>
            {locationError && <p role="status" className="mt-2 text-sm text-amber-700">{locationError}</p>}
          </div>

          </div>
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-6">
            <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Job summary</p>
            <h2 className="mt-2 text-xl font-black">What happens next</h2>
            <div className="mt-5 space-y-4 text-sm">
              <div className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orange-50 text-xs font-black text-primary-700">1</span><p><strong>Post your request</strong><br/><span className="text-slate-500">We notify nearby professionals.</span></p></div>
              <div className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-50 text-xs font-black text-blue-700">2</span><p><strong>Choose a handyman</strong><br/><span className="text-slate-500">Compare ratings and distance.</span></p></div>
              <div className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-black text-teal-700">3</span><p><strong>Track the work</strong><br/><span className="text-slate-500">Chat and follow live progress.</span></p></div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-xl bg-primary-600 py-3.5 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(234,88,12,.16)] disabled:opacity-50"
            >
              {loading ? 'Creating job...' : 'Submit job request'}
            </button>
          </aside>
        </form>
      </div>
    </main>
  );
}
