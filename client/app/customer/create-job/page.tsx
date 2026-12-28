'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import dynamic from 'next/dynamic';
import { isNativeApp } from '@/lib/platform';
import type { MapHandyman } from '@/components/HandymenMap';
import { Screen, TopBar } from '@/components/ui/Screen';
import Icon from '@/components/ui/Icon';
import { CATEGORIES } from '@/lib/jobs';

const HandymenMap = dynamic(() => import('@/components/HandymenMap'), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-2xl bg-white/50" />,
});

const DESCRIPTION_LIMIT = 1000;

const QUICK_STARTS = [
  'Leaking tap or pipe',
  'Blocked drain',
  'Power outlet not working',
  'Door or cabinet repair',
  'AC not cooling',
  'Room needs painting',
];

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
  // Voice input uses the browser's speech recognition. The iOS and Android apps'
  // web views don't support it (and the apps don't ask for the microphone), so
  // the button only shows in browsers that have it. Phone keyboards still offer
  // voice typing in the text box.
  const [voiceAvailable, setVoiceAvailable] = useState(false);
  useEffect(() => {
    setVoiceAvailable(!isNativeApp() && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window));
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    detectLocation();
  }, [authReady, user, router]);

  // Prefill from the home screen search box or a category tile.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const text = params.get('q');
    const preset = params.get('category');
    if (text) setDescription(text.slice(0, DESCRIPTION_LIMIT));
    if (preset && CATEGORIES.some((item) => item.value === preset)) {
      setCategory(preset);
      setCategoryTouched(true);
    }
  }, []);

  const [locating, setLocating] = useState(false);
  const [category, setCategory] = useState('');
  const [suggestedCategory, setSuggestedCategory] = useState('');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  // Suggest a category once the customer pauses typing. The suggestion only
  // pre-fills the choice; the customer can always change it.
  useEffect(() => {
    const text = description.trim();
    if (text.length < 10) return;
    const timer = setTimeout(async () => {
      setSuggesting(true);
      try {
        const response = await api.post('/jobs/suggest-category', { description: text });
        setSuggestedCategory(response.data.category);
        if (!categoryTouched) setCategory(response.data.category);
      } catch {
        // Suggestions are optional; the customer can still pick a category.
      } finally {
        setSuggesting(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [description, categoryTouched]);

  // Show the same live handymen map as the home screen, around the job pin,
  // narrowed to the chosen service once there is one.
  const [nearby, setNearby] = useState<MapHandyman[]>([]);
  useEffect(() => {
    if (!location) return;
    const timer = setTimeout(() => {
      api.get('/handymen/nearby', { params: { lat: location.lat, lng: location.lng, ...(category ? { category } : {}) } })
        .then((response) => setNearby(response.data.map((handyman: any) => ({
          id: handyman.id,
          name: handyman.name,
          latitude: handyman.approximateLocation.latitude,
          longitude: handyman.approximateLocation.longitude,
        }))))
        .catch(() => setNearby([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [location?.lat, location?.lng, category]);

  const detectLocation = () => {
    const savedLocation = user?.latitude !== undefined && user?.longitude !== undefined && user.latitude !== null && user.longitude !== null
      ? { lat: user.latitude, lng: user.longitude }
      : null;

    if (!navigator.geolocation) {
      setLocation(savedLocation);
      if (savedLocation) {
        setLocationInputs({ latitude: String(savedLocation.lat), longitude: String(savedLocation.lng) });
      }
      setLocationError('This browser does not support location detection. Enter the job coordinates below.');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const currentLocation = { lat: position.coords.latitude, lng: position.coords.longitude };
        setLocation(currentLocation);
        setLocationInputs({ latitude: String(currentLocation.lat), longitude: String(currentLocation.lng) });
        setLocationError('');
        setLocating(false);
      },
      () => {
        setLocation((previous) => previous ?? savedLocation);
        if (savedLocation) {
          setLocationInputs((previous) => previous.latitude ? previous : { latitude: String(savedLocation.lat), longitude: String(savedLocation.lng) });
        }
        setLocationError('We couldn\'t detect your location. Allow location access, or enter the job coordinates below.');
        setLocating(false);
      },
      // Without a timeout the page waits forever when the device has no fix yet.
      { maximumAge: 60000, timeout: 10000 }
    );
  };

  const addQuickStart = (text: string) => {
    setDescription((previous) => {
      if (previous.toLowerCase().includes(text.toLowerCase())) return previous;
      const next = previous.trim() ? `${previous.trim()}. ${text}` : text;
      return next.slice(0, DESCRIPTION_LIMIT);
    });
  };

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
          setDescription(prev => (prev + (prev ? ' ' : '') + transcript).slice(0, DESCRIPTION_LIMIT));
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
      setError('Add the job location so we can find professionals nearby.');
      return;
    }

    setLoading(true);

    try {
      const response = await api.post('/jobs', {
        description: description.trim(),
        category: category || undefined,
        latitude: location.lat,
        longitude: location.lng,
        address,
      });

      // Open the job with the "available handymen" popup showing.
      router.push(`/customer/job?id=${response.data.id}&find=1`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to create job');
    } finally {
      setLoading(false);
    }
  };

  const descriptionReady = description.trim().length > 0;
  const locationReady = Boolean(location);
  const categoryReady = Boolean(category);
  const canSubmit = descriptionReady && locationReady && !loading;
  const categoryLabel = CATEGORIES.find((item) => item.value === category)?.label;

  const sectionNumber = (done: boolean, n: number) => (
    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? 'bg-mint-200 text-mint-700' : 'bg-primary-400 text-[#261a00]'}`}>
      {done ? <Icon name="check" className="h-4 w-4" strokeWidth={2.5} /> : n}
    </span>
  );

  return (
    <Screen>
      <TopBar back title="New request" subtitle="Tell us what needs fixing" />

      {error && <div role="alert" className="alert-error mb-4">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4 pb-28">
        {/* Step 1: the problem */}
        <section className="glass-card p-5">
          <div className="flex items-center gap-3">
            {sectionNumber(descriptionReady, 1)}
            <div>
              <h2 className="text-lg font-bold">Describe the problem</h2>
              <p className="text-sm text-slate-600">What&apos;s wrong, where, and since when.</p>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-white/80 bg-white/75 transition focus-within:border-primary-400 focus-within:ring-4 focus-within:ring-primary-200/60">
            <label htmlFor="description" className="sr-only">Describe the problem</label>
            <textarea
              id="description"
              rows={5}
              maxLength={DESCRIPTION_LIMIT}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="block w-full resize-none border-0 bg-transparent px-4 py-3.5 text-[15px] leading-7 placeholder:text-slate-400 focus:outline-none"
              placeholder="e.g. The kitchen sink pipe has been leaking under the cabinet since yesterday."
            />
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-3 py-2">
              {voiceAvailable ? (
              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                aria-pressed={recording}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition ${recording ? 'bg-red-600 text-white' : 'bg-white text-slate-700 hover:bg-primary-50'}`}
              >
                {recording ? <><span className="h-2 w-2 animate-pulse rounded-full bg-white" />Listening… tap to stop</> : <><Icon name="mic" className="h-4 w-4" />Describe by voice</>}
              </button>
              ) : <span />}
              <span className={`text-xs font-medium ${description.length > DESCRIPTION_LIMIT * 0.9 ? 'text-primary-700' : 'text-slate-400'}`}>
                {description.length}/{DESCRIPTION_LIMIT}
              </span>
            </div>
          </div>

          {voiceAvailable && <p className="mt-2 text-xs text-slate-500">Voice is turned into text by your browser or phone. HandyMan gets only the text.</p>}

          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {QUICK_STARTS.map((item) => (
              <button key={item} type="button" onClick={() => addQuickStart(item)} className="chip shrink-0 text-xs">
                <Icon name="plus" className="h-3.5 w-3.5" />{item}
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: service type */}
        <section className="glass-card p-5">
          <div className="flex items-center gap-3">
            {sectionNumber(categoryReady, 2)}
            <div>
              <h2 className="text-lg font-bold">Service type</h2>
              <p className="text-sm text-slate-600">
                {suggesting ? 'Suggesting a service type…' : suggestedCategory ? 'Suggested from your description. Change it if needed.' : 'Pick one, or we\'ll suggest it from your description.'}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Service type">
            {CATEGORIES.map((item) => {
              const selected = category === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => { setCategory(item.value); setCategoryTouched(true); }}
                  className={`relative flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-xs font-semibold transition ${
                    selected ? 'border-primary-400 bg-primary-400 text-[#261a00] shadow-amber' : 'border-white/80 bg-white/60 text-slate-700 hover:bg-white'
                  }`}
                >
                  <Icon name={item.icon} className="h-6 w-6" />
                  {item.label}
                  {suggestedCategory === item.value && (
                    <span className={`absolute -top-2 right-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${selected ? 'bg-ink text-primary-300' : 'bg-mint-200 text-mint-700'}`}>Suggested</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 3: location */}
        <section className="glass-card p-5">
          <div className="flex items-center gap-3">
            {sectionNumber(locationReady, 3)}
            <div>
              <h2 className="text-lg font-bold">Job location</h2>
              <p className="text-sm text-slate-600">A handyman sees the exact place only after accepting.</p>
            </div>
          </div>

          <button type="button" onClick={detectLocation} disabled={locating} className="btn-secondary mt-4 w-full py-3 text-sm">
            <Icon name="navigate" className="h-4 w-4" />
            {locating ? 'Locating…' : 'Use my current location'}
          </button>

          <div className="mt-3">
            <label htmlFor="address" className="field-label">Address <span className="font-normal text-slate-500">(optional)</span></label>
            <input
              id="address"
              type="text"
              autoComplete="street-address"
              placeholder="Street, house number, area"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="field"
            />
          </div>

          <div className="mt-3 overflow-hidden rounded-2xl border border-white/70">
            {location ? (
              <HandymenMap
                center={location}
                centerLabel="Job"
                handymen={nearby}
                animate
                zoom={14}
                height="260px"
                onMapClick={(loc) => {
                  setLocation(loc);
                  setLocationInputs({ latitude: String(loc.lat), longitude: String(loc.lng) });
                  setLocationError('');
                }}
              />
            ) : (
              <div className="grid h-40 place-items-center bg-white/40 p-5 text-center">
                <div>
                  <Icon name="pin" className="mx-auto h-7 w-7 text-slate-500" />
                  <p className="mt-1 text-sm font-bold">{locating ? 'Finding your location…' : 'No location set yet'}</p>
                  <p className="text-xs text-slate-600">Use your current location, or enter coordinates below.</p>
                </div>
              </div>
            )}
          </div>
          {location && (
            <p className="mt-2 text-xs text-slate-600">
              <strong className="font-semibold text-ink">
                {nearby.length === 0
                  ? `No available ${categoryLabel ? categoryLabel.toLowerCase() + ' ' : ''}handymen within 10 km yet.`
                  : `${nearby.length} ${categoryLabel ? categoryLabel.toLowerCase() + ' ' : ''}handym${nearby.length === 1 ? 'a' : 'e'}n nearby.`}
              </strong>{' '}
              Tap the map or drag the pin to set the job location. Icons show approximate areas.
            </p>
          )}
          {locationError && <p role="status" className="mt-3 rounded-2xl bg-primary-50/90 px-3 py-2 text-sm text-primary-800">{locationError}</p>}

          <details className="group mt-3" open={!location && !locating}>
            <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700 hover:text-primary-700">
              <span className="inline-block transition group-open:rotate-90">›</span> Enter coordinates manually
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-600">
                Latitude
                <input type="number" step="any" value={locationInputs.latitude} onChange={(event) => updateLocationInputs('latitude', event.target.value)} placeholder="e.g. 0.3476" className="field mt-1 py-2.5 text-sm" />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Longitude
                <input type="number" step="any" value={locationInputs.longitude} onChange={(event) => updateLocationInputs('longitude', event.target.value)} placeholder="e.g. 32.5825" className="field mt-1 py-2.5 text-sm" />
              </label>
            </div>
          </details>
        </section>

        <div className="fixed inset-x-0 bottom-0 z-40 px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-md rounded-[2rem] border border-white/70 bg-[#fdf6e3]/90 p-2 shadow-[0_12px_40px_rgba(18,28,42,.14)] backdrop-blur-xl md:max-w-xl">
            <button type="submit" disabled={!canSubmit} className="btn-primary w-full">
              {loading ? 'Sending request…' : <>Request a handyman <Icon name="arrowRight" /></>}
            </button>
            <p className="px-3 pb-1 pt-2 text-center text-xs text-slate-600">
              {canSubmit || loading
                ? `${categoryLabel ? categoryLabel + ' · ' : ''}The handyman confirms the price with you. Extra costs need your approval.`
                : `Add ${!descriptionReady ? 'a description' : ''}${!descriptionReady && !locationReady ? ' and ' : ''}${!locationReady ? 'the job location' : ''} to continue.`}
            </p>
          </div>
        </div>
      </form>
    </Screen>
  );
}
