'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import Map from '@/components/Map';

export default function CreateJobPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<any>(null);

  useEffect(() => {
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    // Get user's current location
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        (error) => {
          console.error('Geolocation error:', error);
          // Default to a fallback location
          setLocation({ lat: 37.7749, lng: -122.4194 });
        }
      );
    }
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
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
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
            <Map
              center={location}
              onLocationSelect={(loc) => setLocation(loc)}
              height="300px"
            />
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
            disabled={loading}
            className="w-full bg-primary-600 text-white py-3 rounded-lg font-semibold hover:bg-primary-700 transition disabled:opacity-50"
          >
            {loading ? 'Creating Job...' : 'Create Job Request'}
          </button>
        </form>
      </div>
    </div>
  );
}
