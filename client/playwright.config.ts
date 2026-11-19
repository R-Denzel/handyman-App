import { defineConfig } from '@playwright/test';

const live = process.env.RUN_LIVE_BOOKING_TESTS === '1';
const baseURL = live ? 'http://localhost:3000' : 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  use: { baseURL, headless: true, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: live ? 'npm run dev -- --port 3000' : 'npm run start -- --hostname 127.0.0.1 --port 3100',
    url: baseURL,
    reuseExistingServer: live,
    timeout: 120000,
  },
});
