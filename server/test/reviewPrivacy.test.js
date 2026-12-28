import test from 'node:test';
import assert from 'node:assert/strict';
import { hideReviews, sanitizeJob } from '../services/reviewPrivacy.js';

const job = (over = {}) => ({
  id: 'job1', customerId: 'c', handymanId: 'h', status: 'ACCEPTED', address: '12 Plot Road',
  latitude: 0.31361, longitude: 32.58111, customerRating: 5,
  customer: { id: 'c', name: 'Ann', email: 'ann@example.com', phone: '0700' },
  handyman: { id: 'h', name: 'Ben', email: 'ben@example.com', phone: '0711' },
  ...over,
});

test('the customer and the handyman who accepted see the exact place', () => {
  for (const viewer of ['c', 'h']) {
    const seen = sanitizeJob(job(), viewer);
    assert.equal(seen.address, '12 Plot Road');
    assert.equal(seen.latitude, 0.31361);
  }
});

test('everyone else gets an approximate place and no address', () => {
  const cases = [
    sanitizeJob(job({ status: 'PENDING', handymanId: null, handyman: null }), 'other'),
    sanitizeJob(job({ status: 'PENDING' }), 'h'), // asked, but not accepted yet
    sanitizeJob(job(), undefined),
  ];
  for (const seen of cases) {
    assert.equal(seen.address, '');
    assert.notEqual(seen.latitude, 0.31361);
    assert.ok(Math.abs(seen.latitude - 0.31361) < 0.01);
  }
});

test('emails are never sent, and phones only while a job is active', () => {
  assert.equal(sanitizeJob(job(), 'h').customer.phone, '0700');
  for (const status of ['PENDING', 'COMPLETED', 'CANCELLED']) assert.equal('phone' in sanitizeJob(job({ status }), 'h').customer, false, status);
  assert.equal('email' in sanitizeJob(job(), 'h').customer, false);
});

test('applying the middleware twice changes nothing more', () => {
  let sent;
  const req = { user: { id: 'other' } };
  const res = { locals: {}, json: (body) => { sent = body; } };
  hideReviews(req, res, () => {});
  hideReviews(req, res, () => {});
  res.json(job());
  assert.equal(sent.customerHasRated, true);
  assert.equal(sent.latitude, sanitizeJob(job(), 'other').latitude);
});
