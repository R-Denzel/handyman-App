import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { GoogleUnavailableError, googleClient, verifyGoogleCredential } from '../services/googleAuth.js';

const pem = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };
const google = generateKeyPairSync('rsa', { modulusLength: 2048, ...pem });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048, ...pem });

process.env.GOOGLE_CLIENT_ID = 'web-client, android-client';
const servesKeys = async () => ({ certs: { k1: google.publicKey } });
googleClient.getFederatedSignonCertsAsync = servesKeys;

const claims = { sub: '123', email: 'Ann@Example.com', email_verified: true, name: 'Ann' };
const sign = (payload = {}, { key = google.privateKey, aud = 'web-client', iss = 'https://accounts.google.com', expiresIn = '1h' } = {}) =>
  jwt.sign({ ...claims, ...payload }, key, { algorithm: 'RS256', keyid: 'k1', audience: aud, issuer: iss, expiresIn });

test('accepts a valid token and normalises the email', async () => {
  assert.deepEqual(await verifyGoogleCredential(sign()), { googleId: '123', email: 'ann@example.com', name: 'Ann' });
});

test('accepts every configured client ID', async () => {
  assert.ok(await verifyGoogleCredential(sign({}, { aud: 'android-client' })));
});

test('falls back to the email when Google sends no name', async () => {
  assert.equal((await verifyGoogleCredential(sign({ name: undefined }))).name, 'ann');
});

test('rejects tokens that are not proof of identity for this app', async () => {
  const bad = {
    'other app': sign({}, { aud: 'someone-else' }),
    'other issuer': sign({}, { iss: 'https://evil.example' }),
    'other signer': sign({}, { key: stranger.privateKey }),
    // The library allows 5 minutes of clock skew.
    expired: sign({}, { expiresIn: -3600 }),
    'unverified email': sign({ email_verified: false }),
    'missing email': sign({ email: undefined }),
    garbage: 'not-a-token',
  };
  for (const [name, token] of Object.entries(bad)) {
    assert.equal(await verifyGoogleCredential(token), null, name);
  }
});

test('refuses to run without a client ID', async (t) => {
  t.after(() => { process.env.GOOGLE_CLIENT_ID = 'web-client, android-client'; });
  process.env.GOOGLE_CLIENT_ID = '';
  await assert.rejects(verifyGoogleCredential(sign()));
});

test('reports a key download failure separately from a bad token', async (t) => {
  t.after(() => { googleClient.getFederatedSignonCertsAsync = servesKeys; });
  googleClient.getFederatedSignonCertsAsync = async () => { throw new Error('offline'); };
  await assert.rejects(verifyGoogleCredential(sign()), GoogleUnavailableError);
});
