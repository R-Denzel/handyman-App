import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

test('two real accounts discover, accept, chat, agree a price, and complete a booking', async ({ browser, request }) => {
  test.skip(process.env.RUN_LIVE_BOOKING_TESTS !== '1', 'Requires the local API and isolated local PostgreSQL database');
  test.setTimeout(90000);
  const requireServer = createRequire(resolve(process.cwd(), '../server/package.json'));
  requireServer('dotenv').config({ path: resolve(process.cwd(), '../server/.env') });
  const database = new URL(process.env.DATABASE_URL!);
  expect(database.hostname).toBe('localhost');
  expect(database.port).toBe('5433');
  expect(database.pathname).toBe('/handyman');
  const { PrismaClient } = requireServer('@prisma/client');
  const prisma = new PrismaClient();
  const accounts: Array<{ user: { id: string }; token: string }> = [];
  const api = 'http://localhost:5000/api';
  const customerContext = await browser.newContext({ baseURL: 'http://localhost:3000', geolocation: { latitude: 0, longitude: 0 }, permissions: ['geolocation'] });
  const providerContext = await browser.newContext({ baseURL: 'http://localhost:3000', geolocation: { latitude: 0, longitude: 0 }, permissions: ['geolocation'] });
  const description = `Live browser tap repair ${randomUUID()}`;
  try {
    for (const role of ['CUSTOMER', 'HANDYMAN']) {
      const response = await request.post(`${api}/auth/register`, { data: { name: 'Browser Test', email: `browser-${randomUUID()}@example.com`, password: randomUUID(), role } });
      expect(response.status()).toBe(201);
      accounts.push(await response.json());
    }
    const [customer, provider] = accounts;
    const profile = await request.put(`${api}/handymen/${provider.user.id}`, { headers: { Authorization: `Bearer ${provider.token}` }, data: { serviceCategories: ['PLUMBING'], latitude: 0, longitude: 0, isAvailable: true } });
    expect(profile.status()).toBe(200);
    await customerContext.addInitScript(token => localStorage.setItem('token', token), customer.token);
    await providerContext.addInitScript(token => localStorage.setItem('token', token), provider.token);
    // External Maps is separate from local booking and communication verification.
    for (const context of [customerContext, providerContext]) await context.route('**/maps.googleapis.com/**', route => route.abort());
    const customerPage = await customerContext.newPage();
    const providerPage = await providerContext.newPage();
    await providerPage.goto('/handyman/dashboard');
    await expect(providerPage.getByRole('heading', { name: 'Available Jobs' })).toBeVisible();
    await customerPage.goto('/customer/create-job');
    await customerPage.getByLabel('Service category').selectOption('PLUMBING');
    await customerPage.getByLabel('Describe the Problem').fill(description);
    await customerPage.getByRole('button', { name: 'Confirm this service location' }).click();
    await customerPage.getByRole('button', { name: 'Create Job Request' }).click();
    await expect(customerPage).toHaveURL(/\/customer\/job\/[^/]+$/);
    await expect(providerPage.getByRole('heading', { name: description })).toBeVisible({ timeout: 15000 });
    await providerPage.getByRole('heading', { name: description }).locator('..').getByRole('link', { name: 'View Details' }).click();
    await providerPage.getByRole('button', { name: 'Accept Job' }).click();
    await expect(customerPage.getByText('accepted', { exact: true })).toBeVisible();
    await customerPage.getByPlaceholder('Type a message...').fill('Can you repair the tap today?');
    await customerPage.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(providerPage.getByText('Can you repair the tap today?', { exact: true })).toBeVisible();
    await providerPage.getByPlaceholder('Type a message...').fill('Yes, I can repair it today.');
    await providerPage.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(customerPage.getByText('Yes, I can repair it today.', { exact: true })).toBeVisible();
    await providerPage.getByRole('button', { name: 'Start Job', exact: true }).click();
    await expect(customerPage.getByText('in progress', { exact: true })).toBeVisible();
    await providerPage.getByPlaceholder('Additional amount').fill('5000');
    await providerPage.getByRole('button', { name: 'Request', exact: true }).click();
    await customerPage.getByRole('button', { name: 'Approve Extension' }).click();
    await expect(providerPage.getByRole('button', { name: 'Complete Job' })).toBeEnabled();
    providerPage.on('dialog', dialog => dialog.accept());
    await providerPage.getByRole('button', { name: 'Complete Job' }).click();
    await expect(customerPage.getByText('completed', { exact: true })).toBeVisible();
    const saved = await prisma.job.findFirst({ where: { customerId: customer.user.id, description } });
    expect(saved.status).toBe('COMPLETED');
    expect(saved.finalPrice).toBe(saved.basePrice + 5000);
  } finally {
    await customerContext.close();
    await providerContext.close();
    const ids = accounts.map(account => account.user.id);
    // Only accounts registered in this test and their jobs are eligible for cleanup.
    if (ids.length) {
      await prisma.job.deleteMany({ where: { customerId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.$disconnect();
  }
});
