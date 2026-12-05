import type { MetadataRoute } from 'next';

// Lets people add HandyMan to their phone's home screen with the logo as the icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HandyMan',
    short_name: 'HandyMan',
    description: 'Request local professionals for home repairs and follow the job from request to review.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f5fafa',
    theme_color: '#fbbf24',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
