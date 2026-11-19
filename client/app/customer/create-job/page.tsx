'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import Map from '@/components/Map';

export default function CreateJobPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState({ lat: 0.3476, lng: 32.5825 });
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<any>(null);
  const [manualLocation, setManualLocation] = useState(true);
  const locationEdited = useRef(false);
  const [category, setCategory] = useState('');
  const [prices, setPrices] = useState<Record<string, number | null>>({});

  useEffect(() => {
    let active = true;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    api.get('/jobs/pricing').then(response => setPrices(response.data.prices)).catch(() => setError('Unable to load service prices. Please refresh to retry.'));
    // Get user's current location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!active || locationEdited.current) return;
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        (error) => {
          if (!active || locationEdited.current) return;
          console.error('Geolocation error:', error);
          setError('Automatic location is unavailable. Enter your coordinates or select your location on the map.');
          setManualLocation(true);
        },
        { timeout: 10000, maximumAge: 60000 }
      );
    } else {
      setError('Automatic location is unavailable. Please enter your coordinates.');
      setManualLocation(true);
    }
    return () => { active = false; };
  }, [user, router]);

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

    if (!category) { setError('Choose the service category that matches the work.'); return; }
    if (!description.trim()) {
      setError('Please describe the problem');
      return;
    }

    if (!location) {
      setError('Please select a location');
      return;
    }
    if (manualLocation) { setError('Confirm your service location before submitting.'); return; }

    setLoading(true);

    try {
      const response = await api.post('/jobs', {
        description,
        category,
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

  if (!location) {
    return <div className="min-h-screen flex items-center justify-center">Loading location...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <button
            onClick={() => router.back()}
            className="text-primary-600 hover:text-primary-700"
          >
            ← Back
          </button>
        </div>
      </nav>

      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <h1 className="text-3xl font-bold mb-6">Create Job Request</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="category" className="block font-medium mb-2">Service category</label>
            <select id="category" required value={category} onChange={e => setCategory(e.target.value)} className="w-full border rounded-lg p-3">
              <option value="" disabled>Choose a service category</option>
              {['PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'PAINTING', 'APPLIANCE_REPAIR', 'HVAC', 'GENERAL'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
            </select>
            <p className="mt-2">{!category ? 'Choose the category that matches the work so the right providers can find your request.' : prices[category] ? `Minimum service fee: UGX ${prices[category]?.toLocaleString()}` : 'Booking is unavailable for this category until prices are configured.'}</p>
            <p className="mt-2 text-sm text-gray-600">Pay the handyman directly by cash or mobile money. Any additional cost requires your approval. This app does not collect payments.</p>
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
              Describe the Problem
            </label>
            <textarea
              id="description"
              rows={4}
              minLength={5}
              maxLength={5000}
              required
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
            <Map
              center={location}
              onLocationSelect={(loc) => { locationEdited.current = true; setLocation(loc); setManualLocation(true); }}
              height="300px"
            />
            <div className="grid grid-cols-2 gap-3 mt-3">
              <label>Latitude<input type="number" min={-90} max={90} step="any" value={location.lat} onChange={e => { locationEdited.current = true; setLocation({ ...location, lat: Number(e.target.value) }); setManualLocation(true); }} className="w-full border rounded p-2" /></label>
              <label>Longitude<input type="number" min={-180} max={180} step="any" value={location.lng} onChange={e => { locationEdited.current = true; setLocation({ ...location, lng: Number(e.target.value) }); setManualLocation(true); }} className="w-full border rounded p-2" /></label>
            </div>
            <button type="button" onClick={() => { locationEdited.current = true; setManualLocation(false); setError(''); }} className="mt-2 text-primary-600 underline">Confirm this service location</button>
            {manualLocation && <p className="text-amber-700">Please confirm the coordinates match where the work is needed.</p>}
            <input
              type="text"
              placeholder="Address (optional)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-2 w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !prices[category]}
            className="w-full bg-primary-600 text-white py-3 rounded-lg font-semibold hover:bg-primary-700 transition disabled:opacity-50"
          >
            {loading ? 'Creating Job...' : 'Create Job Request'}
          </button>
        </form>
      </div>
    </div>
  );
}
