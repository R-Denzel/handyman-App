'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import Map from '@/components/Map';

const DESCRIPTION_LIMIT = 1000;

const QUICK_STARTS = [
  'Leaking tap or pipe',
  'Blocked drain',
  'Power outlet not working',
  'Door or cabinet repair',
  'AC not cooling',
  'Room needs painting',
];

const CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'PLUMBING', label: 'Plumbing' },
  { value: 'ELECTRICAL', label: 'Electrical' },
  { value: 'CARPENTRY', label: 'Carpentry' },
  { value: 'PAINTING', label: 'Painting' },
  { value: 'APPLIANCE_REPAIR', label: 'Appliance repair' },
  { value: 'HVAC', label: 'Heating and cooling' },
  { value: 'TILING', label: 'Tiling' },
  { value: 'TAILORING', label: 'Tailoring' },
  { value: 'GENERAL', label: 'General / other' },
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

  useEffect(() => {
    if (!authReady) return;
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/auth/login');
      return;
    }

    detectLocation();
  }, [authReady, user, router]);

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
      }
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
      router.push(`/customer/job/${response.data.id}?find=1`);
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

  return (
    <main className="min-h-screen bg-[#f7f8fa]">
      <header className="border-b border-slate-200 bg-white px-5 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <button onClick={() => router.back()} className="flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-primary-700">← Back</button>
          <Link href="/" className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary-600 text-sm font-black text-white">H</div>
            <span className="font-black">Handy</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 md:py-10">
        <div className="mb-8 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[.14em] text-primary-700">
            <span className="h-2 w-2 rounded-full bg-primary-500" />
            New service request
          </div>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-950 md:text-4xl">What needs fixing?</h1>
          <p className="mt-2 text-slate-500">Tell us about the problem and where it is. We&apos;ll suggest the right trade and show you professionals nearby who offer it.</p>
        </div>

        {error && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-red-100 text-xs font-black">!</span>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            {/* Step 1: the problem */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.04)] md:p-7">
              <div className="flex items-start gap-4">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-black ${descriptionReady ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-primary-700'}`}>{descriptionReady ? '✓' : '1'}</span>
                <div>
                  <h2 className="text-lg font-black text-slate-950">Describe the problem</h2>
                  <p className="mt-0.5 text-sm text-slate-500">Include what&apos;s wrong, where in the home, and how long it&apos;s been happening.</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 transition focus-within:border-primary-500 focus-within:ring-4 focus-within:ring-orange-100">
                <label htmlFor="description" className="sr-only">Describe the problem</label>
                <textarea
                  id="description"
                  rows={5}
                  maxLength={DESCRIPTION_LIMIT}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="block w-full resize-none rounded-t-xl border-0 bg-transparent px-4 py-3.5 text-[15px] leading-7 text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  placeholder="e.g. The kitchen sink pipe has been leaking under the cabinet since yesterday, and water is pooling on the floor."
                />
                <div className="flex items-center justify-between gap-3 rounded-b-xl border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={recording ? stopRecording : startRecording}
                    aria-pressed={recording}
                    className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                      recording
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-primary-200 hover:text-primary-700'
                    }`}
                  >
                    {recording ? (
                      <><span className="h-2 w-2 animate-pulse rounded-full bg-white" />Listening… tap to stop</>
                    ) : (
                      <><svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>Describe by voice</>
                    )}
                  </button>
                  <span className={`text-xs font-semibold ${description.length > DESCRIPTION_LIMIT * 0.9 ? 'text-amber-700' : 'text-slate-400'}`}>
                    {description.length}/{DESCRIPTION_LIMIT}
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-400">Common requests</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_STARTS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => addQuickStart(item)}
                      className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-primary-200 hover:bg-orange-50 hover:text-primary-700"
                    >
                      + {item}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Step 2: service type */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.04)] md:p-7">
              <div className="flex items-start gap-4">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-black ${categoryReady ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-primary-700'}`}>{categoryReady ? '✓' : '2'}</span>
                <div>
                  <h2 className="text-lg font-black text-slate-950">Service type</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {suggesting
                      ? 'Suggesting a service type…'
                      : suggestedCategory
                        ? 'We suggested one from your description. Change it if it doesn\'t look right.'
                        : 'Pick the trade that fits best, or we\'ll suggest one from your description.'}
                  </p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Service type">
                {CATEGORIES.map((item) => {
                  const selected = category === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => { setCategory(item.value); setCategoryTouched(true); }}
                      className={`relative rounded-xl border px-3 py-3 text-left text-sm font-bold transition ${
                        selected
                          ? 'border-primary-500 bg-orange-50 text-primary-800 ring-4 ring-orange-100'
                          : 'border-slate-200 text-slate-700 hover:border-primary-200 hover:bg-orange-50/50'
                      }`}
                    >
                      {item.label}
                      {suggestedCategory === item.value && (
                        <span className="mt-1 block text-[11px] font-extrabold uppercase tracking-[.08em] text-primary-600">Suggested</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 3: location */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.04)] md:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-4">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-black ${locationReady ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-primary-700'}`}>{locationReady ? '✓' : '3'}</span>
                  <div>
                    <h2 className="text-lg font-black text-slate-950">Job location</h2>
                    <p className="mt-0.5 text-sm text-slate-500">We only share the exact address with the professional you choose.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locating}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-extrabold text-slate-700 hover:border-primary-200 hover:text-primary-700 disabled:opacity-60"
                >
                  <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="7" /></svg>
                  {locating ? 'Locating…' : 'Use my current location'}
                </button>
              </div>

              <div className="mt-5">
                <label htmlFor="address" className="mb-2 block text-sm font-bold text-slate-700">
                  Address <span className="font-semibold text-slate-400">(optional)</span>
                </label>
                <input
                  id="address"
                  type="text"
                  autoComplete="street-address"
                  placeholder="Street, house or apartment number, area"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-orange-100"
                />
              </div>

              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                {location ? (
                  <Map
                    center={location}
                    onLocationSelect={(loc) => {
                      setLocation(loc);
                      setLocationInputs({ latitude: String(loc.lat), longitude: String(loc.lng) });
                      setLocationError('');
                    }}
                    height="280px"
                  />
                ) : (
                  <div className="grid h-48 place-items-center bg-slate-50 p-5 text-center">
                    <div>
                      <p className="text-sm font-extrabold text-slate-700">{locating ? 'Finding your location…' : 'No location set yet'}</p>
                      <p className="mt-1 text-xs text-slate-500">Use your current location, or enter coordinates below.</p>
                    </div>
                  </div>
                )}
              </div>
              {location && (
                <p className="mt-2 text-xs text-slate-500">Pinned at {location.lat.toFixed(5)}, {location.lng.toFixed(5)}.{process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ? ' Click the map to move the pin.' : ''}</p>
              )}
              {locationError && <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{locationError}</p>}

              <details className="group mt-4" open={!location && !locating}>
                <summary className="cursor-pointer list-none text-sm font-bold text-slate-600 hover:text-primary-700">
                  <span className="inline-block transition group-open:rotate-90">›</span> Enter coordinates manually
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold text-slate-600">
                    Latitude
                    <input
                      type="number"
                      step="any"
                      value={locationInputs.latitude}
                      onChange={(event) => updateLocationInputs('latitude', event.target.value)}
                      placeholder="e.g. 37.7749"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-orange-100"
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
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-orange-100"
                    />
                  </label>
                </div>
              </details>
            </section>
          </div>

          {/* Summary */}
          <aside className="h-fit space-y-4 lg:sticky lg:top-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
              <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Request summary</p>
              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="flex items-start justify-between gap-4 pb-3">
                  <dt className="font-bold text-slate-500">Problem</dt>
                  <dd className={`max-w-[200px] text-right font-semibold ${descriptionReady ? 'line-clamp-2 text-slate-900' : 'text-slate-400'}`}>{descriptionReady ? description.trim() : 'Not described yet'}</dd>
                </div>
                <div className="flex items-start justify-between gap-4 py-3">
                  <dt className="font-bold text-slate-500">Location</dt>
                  <dd className={`max-w-[200px] text-right font-semibold ${locationReady ? 'text-slate-900' : 'text-slate-400'}`}>
                    {address.trim() || (location ? `${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}` : 'Not set')}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4 pt-3">
                  <dt className="font-bold text-slate-500">Service type</dt>
                  <dd className={`text-right font-semibold ${categoryLabel ? 'text-slate-900' : 'text-slate-400'}`}>{categoryLabel || 'Suggested from your description'}</dd>
                </div>
              </dl>
              <button
                type="submit"
                disabled={!canSubmit}
                className="mt-5 w-full rounded-xl bg-primary-600 py-3.5 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(234,88,12,.16)] transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {loading ? 'Submitting request…' : 'Submit request'}
              </button>
              <p className="mt-3 text-center text-xs leading-5 text-slate-500">
                {canSubmit || loading ? 'The professional confirms the price with you. Any extra cost needs your approval.' : `Add ${!descriptionReady ? 'a description' : ''}${!descriptionReady && !locationReady ? ' and ' : ''}${!locationReady ? 'the job location' : ''} to continue.`}
              </p>
            </div>


            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">What happens next</p>
              <ol className="mt-4 space-y-4 text-sm">
                <li className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orange-50 text-xs font-black text-primary-700">1</span><p><strong>We notify nearby pros</strong><br /><span className="text-slate-500">Only those who offer this service.</span></p></li>
                <li className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-50 text-xs font-black text-blue-700">2</span><p><strong>You choose a handyman</strong><br /><span className="text-slate-500">Compare ratings and distance.</span></p></li>
                <li className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-black text-teal-700">3</span><p><strong>Track the work live</strong><br /><span className="text-slate-500">Chat and follow progress.</span></p></li>
              </ol>
            </div>
          </aside>
        </form>
      </div>
    </main>
  );
}
