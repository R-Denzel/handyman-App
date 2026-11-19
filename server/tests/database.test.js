import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

test('local PostgreSQL: competing claims and repeat completion preserve database invariants', { skip: process.env.RUN_DATABASE_TESTS !== '1' }, async () => {
  process.env.NODE_ENV = 'test';
  const { config } = await import('dotenv');
  config();
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname, 'localhost', 'This test is restricted to the isolated local Docker database');
  assert.equal(url.port, '5433');
  assert.equal(url.pathname, '/handyman');
  const { default: prisma } = await import('../config/database.js');
  const { httpServer, io } = await import('../server.js');
  const ids = [];
  const sockets = [];
  let base;
  async function request(path, token, body, method = body === undefined ? 'GET' : 'POST') {
    const response = await fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() };
  }
  try {
    await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${httpServer.address().port}`;
    const accounts = [];
    for (const role of ['CUSTOMER', 'HANDYMAN', 'HANDYMAN']) {
      const response = await request('/auth/register', null, { name: 'Database Test', email: `test-${randomUUID()}@example.com`, password: randomUUID(), role });
      assert.equal(response.status, 201);
      ids.push(response.data.user.id);
      accounts.push(response.data);
      if (role === 'HANDYMAN') assert.equal((await request(`/handymen/${response.data.user.id}`, response.data.token, { serviceCategories: ['PLUMBING'], latitude: 0, longitude: 0, isAvailable: true }, 'PUT')).status, 200);
    }
    const [customer, first, second] = accounts;
    assert.equal((await request('/auth/me', customer.token)).data.user.id, customer.user.id);
    const created = await request('/jobs', customer.token, { description: 'Isolated database test request', category: 'PLUMBING', latitude: 0, longitude: 0 });
    assert.equal(created.status, 201);
    const jobId = created.data.id;
    const claims = await Promise.all([request(`/jobs/${jobId}/accept`, first.token, {}), request(`/jobs/${jobId}/accept`, second.token, {})]);
    assert.deepEqual(claims.map(result => result.status).sort(), [200, 409]);
    const stored = await prisma.job.findUnique({ where: { id: jobId } });
    const winner = [first, second].find(account => account.user.id === stored.handymanId);
    assert.ok(winner);
    const requireClient = createRequire(new URL('../../client/package.json', import.meta.url));
    const { io: connect } = requireClient('socket.io-client');
    const waitFor = (socket, name) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${name}`)), 5000);
      socket.once(name, value => { clearTimeout(timer); resolve(value); });
    });
    const customerSocket = connect(base, { auth: { token: customer.token }, transports: ['websocket'], reconnection: false });
    sockets.push(customerSocket);
    await waitFor(customerSocket, 'connect');
    const membership = await new Promise((resolve, reject) => customerSocket.timeout(5000).emit('join-job', jobId, (error, result) => error ? reject(error) : resolve(result)));
    assert.equal(membership.ok, true);
    assert.equal((await request(`/jobs/${jobId}/reject`, winner.token, {})).status, 200);
    const reassigned = waitFor(customerSocket, 'job-status-changed');
    assert.equal((await request(`/jobs/${jobId}/accept`, winner.token, {})).status, 200);
    assert.equal((await reassigned).status, 'ACCEPTED');
    const outsider = [first, second].find(account => account.user.id !== stored.handymanId);
    assert.equal((await request(`/messages/job/${jobId}`, outsider.token)).status, 403);
    assert.equal((await request('/messages', outsider.token, { jobId, content: 'Unauthorized message' })).status, 403);
    const sent = await request('/messages', customer.token, { jobId, content: 'Please fix the sink' });
    assert.equal(sent.status, 201);
    const history = await request(`/messages/job/${jobId}`, winner.token);
    assert.equal(history.data[0].content, 'Please fix the sink');
    assert.equal(history.data[0].sender.id, customer.user.id);
    assert.equal((await request(`/jobs/${jobId}/complete`, winner.token, {})).status, 409);
    assert.equal((await request(`/jobs/${jobId}/start`, winner.token, {})).status, 200);
    assert.equal((await request(`/jobs/${jobId}/request-extension`, winner.token, { extensionPrice: 5000 })).status, 200);
    assert.equal((await request(`/jobs/${jobId}/complete`, winner.token, {})).status, 409);
    assert.equal((await request(`/jobs/${jobId}/decline-extension`, customer.token, {})).status, 200);
    assert.equal((await request(`/jobs/${jobId}/request-extension`, winner.token, { extensionPrice: 10000 })).status, 200);
    const approved = await request(`/jobs/${jobId}/approve-extension`, customer.token, {});
    assert.equal(approved.data.finalPrice, created.data.basePrice + 10000);
    assert.equal((await request(`/location/job/${jobId}/update`, outsider.token, { latitude: 0, longitude: 0 })).status, 403);
    assert.equal((await request(`/location/job/${jobId}/update`, winner.token, { latitude: 0, longitude: 0 })).status, 200);
    const completions = await Promise.all([request(`/jobs/${jobId}/complete`, winner.token, {}), request(`/jobs/${jobId}/complete`, winner.token, {})]);
    assert.deepEqual(completions.map(result => result.status).sort(), [200, 409]);
    assert.equal((await prisma.user.findUnique({ where: { id: winner.user.id } })).totalJobs, 1);
    assert.equal((await prisma.job.findUnique({ where: { id: jobId } })).status, 'COMPLETED');
    assert.equal((await request(`/location/job/${jobId}/update`, winner.token, { latitude: 0, longitude: 0 })).status, 400);
  } finally {
    sockets.forEach(socket => socket.disconnect());
    // Only IDs returned from registrations in this test are eligible for cleanup.
    if (ids.length) {
      await prisma.job.deleteMany({ where: { customerId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await new Promise(resolve => io.close(resolve));
    await prisma.$disconnect();
  }
});
