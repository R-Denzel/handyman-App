// Builds the static web bundle that the iOS and Android apps ship (client/out).
// The app has no server of its own, so it must be told where the API lives:
//   NEXT_PUBLIC_API_URL=https://your-backend.example.com npm run build:mobile
// Optional: NEXT_PUBLIC_SOCKET_URL (live updates over Socket.IO instead of polling),
// NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.
import { spawnSync } from 'node:child_process';

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
if (!apiUrl) {
  console.error('\nSet NEXT_PUBLIC_API_URL to the hosted backend, for example:');
  console.error('  NEXT_PUBLIC_API_URL=https://handyman.example.com npm run build:mobile\n');
  process.exit(1);
}
if (!/^https:\/\//.test(apiUrl) && !process.env.ALLOW_HTTP_API) {
  console.warn(`\nWarning: ${apiUrl} is not https. iOS and Android block plain http by default.`);
  console.warn('Use an https URL for real builds (set ALLOW_HTTP_API=1 to silence this).\n');
}

const result = spawnSync('npx', ['next', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, MOBILE_BUILD: '1' },
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
