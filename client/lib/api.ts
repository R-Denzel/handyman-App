import axios from 'axios';

// Accept NEXT_PUBLIC_API_URL with or without a trailing /api (the README documents it without).
// When it is not set: localhost talks to the local server on port 5000, and any
// other host (for example a Vercel deployment) uses the same domain's /api.
const onLocalhost = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const rawApiUrl = (process.env.NEXT_PUBLIC_API_URL ?? (typeof window === 'undefined' || onLocalhost ? 'http://localhost:5000' : '')).replace(/\/+$/, '');
const API_URL = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;


