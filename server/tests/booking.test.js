import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import jwt from 'jsonwebtoken';
import prisma from '../config/database.js';
import { accessToken, passwordVersion } from '../services/tokens.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-test-secret-never-used-for-production';
const { app, httpServer, io } = await import('../server.js');
const requireClient = createRequire(new URL('../../client/package.json', import.meta.url));
const { io: connect } = requireClient('socket.io-client');
const users = {
  customer: { id: 'customer', role: 'CUSTOMER', name: 'Customer' },
  first: { id: 'first', role: 'HANDYMAN', name: 'First', serviceCategories: ['PLUMBING'], isAvailable: true, latitude: 0, longitude: 0 },
  second: { id: 'second', role: 'HANDYMAN', name: 'Second', serviceCategories: ['PLUMBING'], isAvailable: true, latitude: 0, longitude: 0 },
  outsider: { id: 'outsider', role: 'CUSTOMER', name: 'Outsider' },
};
for (const user of Object.values(users)) { user.password = 'test-password-hash'; user.email = `${user.id}@example.com`; }
let job;
let completed = 0;
let base;
const messages = [];
const sockets = [];
const snapshot = () => ({ ...job, customer: { id: 'customer', name: 'Customer', phone: 'private' }, handyman: job.handymanId ? users[job.handymanId] : null });
const match = where => Object.entries(where).every(([key, value]) => value && typeof value === 'object' && 'in' in value ? value.in.includes(job[key]) : job[key] === value);

before(async () => {
  // Exercise real HTTP middleware/routes and Socket.IO using a deterministic persistence adapter.
  // PostgreSQL transaction/locking behavior still requires the staging acceptance check.
  prisma.user.findUnique = async ({ where }) => users[where.id] || Object.values(users).find(user => user.email === where.email) || null;
  prisma.user.create = async ({ data }) => {
    const user = { id: 'registered', ...data };
    users.registered = user;
    const { password, ...safe } = user;
    return safe;
  };
  prisma.user.updateMany = async ({ where, data }) => {
    const user = users[where.id];
    if (!user || user.password !== where.password) return { count: 0 };
    Object.assign(user, data); return { count: 1 };
  };
  prisma.user.update = async () => { completed++; return users.first; };
  prisma.job.findUnique = async ({ where }) => where.id === job?.id ? snapshot() : null;
  prisma.job.findMany = async () => job ? [snapshot()] : [];
  prisma.job.updateMany = async ({ where, data }) => {
    if (!match(where)) return { count: 0 };
    Object.assign(job, data); return { count: 1 };
  };
  prisma.job.create = async ({ data }) => {
    job = { id: 'job', status: 'PENDING', handymanId: null, extensionPrice: null, finalPrice: null, ...data }; return snapshot();
  };
  prisma.message.create = async ({ data }) => {
    const message = { id: String(messages.length + 1), ...data, sender: users[data.senderId], createdAt: new Date().toISOString() };
    messages.push(message); return message;
  };
  prisma.message.findMany = async () => messages;
  prisma.locationUpdate.create = async ({ data }) => ({ id: 'position', ...data, timestamp: new Date() });
  prisma.$transaction = async callback => callback(prisma);
  await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${httpServer.address().port}`;
});
after(async () => {
  sockets.forEach(socket => socket.disconnect());
  await new Promise(resolve => io.close(resolve));
  await prisma.$disconnect();
});
const token = id => accessToken(users[id]);
async function request(path, user, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${token(user)}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, data: await response.json() };
}
function socketFor(user) {
  const socket = connect(base, { auth: user ? { token: token(user) } : {}, transports: ['websocket'], reconnection: false });
  sockets.push(socket); return socket;
}
const event = (socket, name) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${name}`)), 3000);
  socket.once(name, data => { clearTimeout(timer); resolve(data); });
});
const join = (socket, id) => new Promise((resolve, reject) => socket.timeout(3000).emit('join-job', id, (err, value) => err ? reject(err) : resolve(value)));

test('booking, pricing, repeat-safe completion and room authorization', async () => {
  assert.equal((await request('/jobs')).status, 401);
  assert.equal((await request('/jobs', 'customer', { description: 'Leak', latitude: 91, longitude: 0 })).status, 400);
  // Avoid any external AI call in tests by exercising the adapter's initial job directly.
  job = { id: 'job', customerId: 'customer', handymanId: null, category: 'PLUMBING', status: 'PENDING', description: 'Leaking sink', latitude: 0, longitude: 0, address: 'Private home', basePrice: 50, extensionPrice: null, finalPrice: null };
  const available = await request('/jobs', 'first');
  assert.equal(available.data.length, 1);
  assert.equal(available.data[0].customer.phone, undefined);
  assert.equal(available.data[0].address, 'Exact location shared after acceptance');
  assert.equal((await request('/jobs/job', 'first')).status, 200);
  assert.equal((await request('/jobs/job', 'outsider')).status, 403);

  const unauthenticated = socketFor();
  assert.match((await event(unauthenticated, 'connect_error')).message, /Authentication/);
  const customer = socketFor('customer'); await event(customer, 'connect');
  const outsider = socketFor('outsider'); await event(outsider, 'connect');
  assert.equal((await join(customer, 'job')).ok, true);
  assert.equal((await join(outsider, 'job')).error, 'Access denied');
  const changed = event(customer, 'job-status-changed');
  const claims = await Promise.all([request('/jobs/job/accept', 'first', {}), request('/jobs/job/accept', 'second', {})]);
  assert.deepEqual(claims.map(value => value.status).sort(), [200, 409]);
  assert.equal((await changed).status, 'ACCEPTED');
  const winner = job.handymanId;
  assert.equal((await request('/jobs/job/complete', winner, {})).status, 409);
  assert.equal((await request('/jobs/job/start', winner, {})).status, 200);
  assert.equal((await request('/jobs/job/request-extension', winner, { extensionPrice: -5 })).status, 400);
  assert.equal((await request('/jobs/job/request-extension', winner, { extensionPrice: 20 })).status, 200);
  assert.equal((await request('/jobs/job/complete', winner, {})).status, 409);
  assert.equal((await request('/jobs/job/approve-extension', 'outsider', {})).status, 403);
  assert.equal((await request('/jobs/job/decline-extension', 'customer', {})).status, 200);
  assert.equal((await request('/jobs/job/request-extension', winner, { extensionPrice: 15 })).status, 200);
  assert.equal((await request('/jobs/job/approve-extension', 'customer', {})).data.finalPrice, 65);
  assert.equal((await request('/jobs/job/request-extension', winner, { extensionPrice: 99 })).status, 409);

  const received = event(customer, 'message');
  assert.equal((await request('/messages', winner, { jobId: 'job', content: 'On my way' })).status, 201);
  assert.equal((await received).sender.id, winner);
  assert.equal((await request('/messages', 'outsider', { jobId: 'job', content: 'intrusion' })).status, 403);
  const location = event(customer, 'location-updated');
  assert.equal((await request('/location/job/job/update', winner, { latitude: 0, longitude: 0 })).status, 200);
  assert.equal((await location).latitude, 0);
  assert.equal((await request('/jobs/job/complete', winner, {})).data.finalPrice, 65);
  assert.equal((await request('/jobs/job/complete', winner, {})).status, 409);
  assert.equal(completed, 1);
  assert.equal((await request('/location/job/job/update', winner, { latitude: 0, longitude: 0 })).status, 400);
});

test('releasing an accepted job reopens it and removes former room access', async () => {
  job = { id: 'job', customerId: 'customer', handymanId: 'first', status: 'ACCEPTED', category: 'PLUMBING', latitude: 0, longitude: 0, basePrice: 50, extensionPrice: null, finalPrice: null };
  const provider = socketFor('first'); await event(provider, 'connect');
  const customer = socketFor('customer'); await event(customer, 'connect');
  assert.equal((await join(customer, 'job')).ok, true);
  assert.equal((await join(provider, 'job')).ok, true);
  assert.equal((await request('/jobs/job/reject', 'first', {})).data.status, 'PENDING');
  assert.equal((await join(provider, 'job')).error, 'Access denied');
  const reassigned = event(customer, 'job-status-changed');
  assert.equal((await request('/jobs/job/accept', 'second', {})).status, 200);
  assert.equal((await reassigned).handymanId, 'second');
  assert.equal(io.sockets.sockets.get(provider.id).rooms.has('job:job'), false);
  assert.equal((await request('/jobs/job/cancel', 'customer', {})).data.status, 'CANCELLED');
  assert.equal((await request('/jobs/job/accept', 'second', {})).status, 409);
});

test('password reset tokens are single-use, cannot authenticate, and revoke old sessions', async () => {
  const old = token('customer');
  const reset = jwt.sign({ userId: 'customer', purpose: 'password-reset', version: passwordVersion(users.customer.password) }, process.env.JWT_SECRET, { expiresIn: '15m' });
  assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${reset}` } })).status, 401);
  assert.equal((await request('/auth/reset-password', null, { token: reset, password: 'new-secure-password' })).status, 200);
  assert.equal((await request('/auth/reset-password', null, { token: reset, password: 'another-password' })).status, 400);
  assert.equal((await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${old}` } })).status, 401);
});

test('registration/login create usable sessions and never return password hashes', async () => {
  assert.equal((await request('/auth/register', null, { email: 'bad', password: 'short', name: 'A', role: 'CUSTOMER' })).status, 400);
  const registration = await request('/auth/register', null, { email: '  NEW@EXAMPLE.COM ', password: 'secure-password', name: 'New Customer', role: 'CUSTOMER' });
  assert.equal(registration.status, 201);
  assert.equal(registration.data.user.email, 'new@example.com');
  assert.equal(registration.data.user.password, undefined);
  const me = await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${registration.data.token}` } });
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.password, undefined);
  const login = await request('/auth/login', null, { email: 'NEW@EXAMPLE.COM', password: 'secure-password' });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.password, undefined);
  assert.equal((await request('/auth/login', null, { email: 'new@example.com', password: 'wrong-password' })).status, 401);
});

test('new bookings use approved UGX prices and valid zero coordinates', async () => {
  const pricing = await request('/jobs/pricing', 'customer');
  assert.equal(pricing.data.currency, 'UGX');
  assert.equal(pricing.data.prices.PLUMBING, 20000);
  const created = await request('/jobs', 'customer', { category: 'PLUMBING', description: 'Please fix the leaking sink', latitude: 0, longitude: 0, basePrice: 1 });
  assert.equal(created.status, 201);
  assert.equal(created.data.basePrice, 20000);
});

test('discovery requires a matching category even for an available nearby provider', async () => {
  job = { id: 'job', customerId: 'customer', handymanId: null, category: 'GENERAL', status: 'PENDING', description: 'Leaking tap', latitude: 0, longitude: 0, address: 'Private home', basePrice: 20000, extensionPrice: null, finalPrice: null };
  assert.equal((await request('/jobs', 'first')).data.length, 0);
  assert.equal((await request('/jobs/job', 'first')).status, 403);
  job.category = 'PLUMBING';
  assert.equal((await request('/jobs', 'first')).data.length, 1);
  assert.equal((await request('/jobs/job', 'first')).status, 200);
});
