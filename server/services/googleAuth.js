import { OAuth2Client } from 'google-auth-library';

// GOOGLE_CLIENT_ID holds the web client ID first, then (comma-separated) any
// Android/iOS client IDs whose tokens should also be accepted.
export function googleClientIds() {
  return (process.env.GOOGLE_CLIENT_ID || '').split(',').map((id) => id.trim()).filter(Boolean);
}

export const googleClient = new OAuth2Client();

// Fetching Google's signing keys failed: a server problem, not a bad token.
export class GoogleUnavailableError extends Error {}

/**
 * Checks the token's signature, issuer, expiry and that it was issued to this
 * app. Returns the Google profile, or null if the token can't be trusted.
 */
export async function verifyGoogleCredential(credential) {
  const audience = googleClientIds();
  // An empty audience would make the library skip the audience check.
  if (audience.length === 0) throw new Error('GOOGLE_CLIENT_ID is not set');

  try {
    await googleClient.getFederatedSignonCertsAsync();
  } catch (error) {
    throw new GoogleUnavailableError('Could not load Google signing keys', { cause: error });
  }

  let payload;
  try {
    payload = (await googleClient.verifyIdToken({ idToken: credential, audience })).getPayload();
  } catch {
    return null;
  }

  if (!payload?.sub || !payload.email || payload.email_verified !== true) return null;
  const email = payload.email.trim().toLowerCase();
  return {
    googleId: payload.sub,
    email,
    name: (payload.name?.trim() || email.split('@')[0]).slice(0, 100),
  };
}
