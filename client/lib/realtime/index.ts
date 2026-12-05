import { io } from 'socket.io-client';
import { PollingClient } from './polling';
import type { RealtimeClient } from './types';

// Picks the transport. Screens only call getSocket() and use on/off/emit.
//
//  - Socket.IO when a socket server is configured (NEXT_PUBLIC_SOCKET_URL, or
//    plain localhost development).
//  - Polling on serverless hosts such as Vercel, which can't hold WebSockets,
//    or when NEXT_PUBLIC_REALTIME=polling.
//
// To use another service later (Ably, Pusher...), add a client implementing
// RealtimeClient and return it from createClient().

let client: RealtimeClient | null = null;
let clientToken: string | null = null;

const useSocketIo = () => {
  if (process.env.NEXT_PUBLIC_REALTIME === 'polling') return false;
  if (process.env.NEXT_PUBLIC_SOCKET_URL) return true;
  return typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
};

function createClient(token: string | null): RealtimeClient {
  if (useSocketIo()) {
    const url = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';
    return io(url, { transports: ['websocket'], auth: { token } });
  }
  return new PollingClient();
}

export const getSocket = (): RealtimeClient => {
  const token = localStorage.getItem('token');
  // A connection authenticates once. If the user logged out or switched
  // accounts, drop it so its rooms match the new user.
  if (client && clientToken !== token) disconnectSocket();
  if (!client) {
    clientToken = token;
    client = createClient(token);
  }
  return client;
};

export const disconnectSocket = () => {
  client?.disconnect();
  client = null;
  clientToken = null;
};
