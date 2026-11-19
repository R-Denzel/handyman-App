import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const passwordVersion = password => createHash('sha256').update(password).digest('hex');
export function accessToken(user) {
  return jwt.sign({ userId: user.id, purpose: 'access', version: passwordVersion(user.password) }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}
export function validSession(decoded, password) {
  return decoded.purpose === 'access' && decoded.version === passwordVersion(password);
}
