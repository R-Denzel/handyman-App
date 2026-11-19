import { test, expect, Page } from '@playwright/test';
import { mapsKeyConfigured } from '../../lib/maps';

const customer = { id: 'customer', name: 'Test Customer', email: 'customer@example.com', role: 'CUSTOMER' };
const provider = { ...customer, id: 'provider', role: 'HANDYMAN' };

async function setup(page: Page, user = customer) {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('token', 'browser-test-token');
      sessionStorage.setItem('seeded', 'true');
    }
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') {
      expect(route.request().headers().authorization).toBe('Bearer browser-test-token');
      return route.fulfill({ json: { user } });
    }
    if (path === '/api/jobs/pricing') return route.fulfill({ json: { prices: { GENERAL: 20000 } } });
    if (path === '/api/jobs') return route.fulfill({ json: [] });
    if (path === '/api/config') return route.fulfill({ json: { serviceArea: 'Kampala, Ntinda', supportPhones: [], supportEmail: '' } });
    return route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  await page.route('**/maps.googleapis.com/**', route => route.abort());
}

test('restores authenticated sessions on direct navigation and refresh, and clears logout', async ({ page }) => {
  await setup(page);
  await page.goto('/customer/dashboard');
  await expect(page.getByText('Hello, Test Customer')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Hello, Test Customer')).toBeVisible();
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  await page.goto('/customer/dashboard');
  await expect(page).toHaveURL(/\/auth\/login$/);
});

test('expired sessions redirect to login', async ({ page }) => {
  await setup(page);
  await page.route('**/api/auth/me', route => route.fulfill({ status: 401, json: { error: 'Invalid token' } }));
  await page.goto('/customer/dashboard');
  await expect(page).toHaveURL(/\/auth\/login$/);
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});

test('stalled geolocation leaves manual entry available and cannot overwrite a confirmed location', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (success: PositionCallback) => { (window as any).finishLocation = success; },
    } });
  });
  await page.goto('/customer/create-job');
  await expect(page.getByRole('heading', { name: 'Create Job Request' })).toBeVisible();
  await expect(page.getByLabel('Service category')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Create Job Request' })).toBeDisabled();
  await page.getByLabel('Service category').selectOption('GENERAL');
  await page.getByLabel('Latitude', { exact: true }).fill('0.4');
  await page.getByLabel('Longitude', { exact: true }).fill('32.6');
  await page.getByRole('button', { name: 'Confirm this service location' }).click();
  await page.evaluate(() => (window as any).finishLocation({ coords: { latitude: 1, longitude: 1 } }));
  await expect(page.getByLabel('Latitude', { exact: true })).toHaveValue('0.4');
  await expect(page.getByLabel('Longitude', { exact: true })).toHaveValue('32.6');
  await page.getByLabel('Describe the Problem').fill('Please fix the leaking sink');
  let submitted: any;
  await page.route('**/api/jobs', async route => {
    submitted = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { id: 'new-job' } });
  });
  await page.getByRole('button', { name: 'Create Job Request' }).click();
  await expect(page).toHaveURL(/\/customer\/job\/new-job$/);
  expect(submitted.latitude).toBe(0.4);
  expect(submitted.longitude).toBe(32.6);
  expect(submitted.category).toBe('GENERAL');
});

for (const role of ['customer', 'handyman']) test(`${role} can retry a failed job request`, async ({ page }) => {
  await setup(page, role === 'customer' ? customer : provider);
  let fail = true;
  await page.route('**/api/jobs/retry-job', route => route.fulfill(fail
    ? { status: 503, json: { error: 'Unavailable' } }
    : { json: { id: 'retry-job', description: 'Repair test sink', category: 'PLUMBING', status: 'PENDING', basePrice: 20000, latitude: 0.4, longitude: 32.6, address: 'Ntinda', customer: { id: 'customer', name: 'Customer' } } }));
  await page.goto(`/${role}/job/retry-job`);
  await expect(page.getByText('Unable to load this job.', { exact: false })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Repair test sink')).toBeVisible();
});

test('denied location and unavailable maps leave booking usable on a phone', async ({ page }) => {
  const configuredMapRequests: boolean[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.hostname === 'maps.googleapis.com' && url.pathname === '/maps/api/js') {
      configuredMapRequests.push(mapsKeyConfigured(url.searchParams.get('key') || undefined));
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      getCurrentPosition: (_success: PositionCallback, failure: PositionErrorCallback) => failure({ code: 1, message: 'Permission denied' } as GeolocationPositionError),
    } });
  });
  await page.goto('/customer/create-job');
  await expect(page.getByText('Automatic location is unavailable.', { exact: false })).toBeVisible();
  await expect(page.getByText('Map unavailable.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Latitude', { exact: true })).toBeVisible();
  await page.getByLabel('Service category').selectOption('GENERAL');
  await page.getByLabel('Describe the Problem').fill('Please fix the leaking sink');
  await page.getByRole('button', { name: 'Create Job Request' }).click();
  await expect(page.getByText('Confirm your service location before submitting.')).toBeVisible();
  expect(configuredMapRequests.every(Boolean)).toBe(true);
});
