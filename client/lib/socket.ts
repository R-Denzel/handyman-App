import { io, Socket } from 'socket.io-client';
import api from '@/lib/api';

// Live updates normally use Socket.IO. Serverless hosts such as Vercel cannot
// keep a WebSocket open, so there the app falls back to polling the same REST
// endpoints every few seconds and emits the same events. The screens don't
// need to know which one they got.
//
// Polling is used when NEXT_PUBLIC_REALTIME=polling, or when no
// NEXT_PUBLIC_SOCKET_URL is set and the app is not running on localhost.

const POLL_MS = 5000;

type Listener = (...args: any[]) => void;

class PollingSocket {
  connected = true;
  private listeners = new Map<string, Set<Listener>>();
  private rooms = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private jobSignatures = new Map<string, string>();
  private seenMessages = new Map<string, Set<string>>();
  private seenLocations = new Map<string, Set<string>>();
  private knownJobIds: Set<string> | null = null;
  private listSignature: string | null = null;
  private busy = false;

  on(event: string, fn: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
    this.start();
    return this;
  }

  off(event: string, fn?: Listener) {
    if (fn) this.listeners.get(event)?.delete(fn);
    else this.listeners.delete(event);
    return this;
  }

  emit(event: string, jobId?: string) {
    if (event === 'join-job' && typeof jobId === 'string') {
      this.rooms.add(jobId);
      void this.tick();
    }
    if (event === 'leave-job' && typeof jobId === 'string') this.rooms.delete(jobId);
    return this;
  }

  disconnect() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
    this.rooms.clear();
  }

  private fire(event: string, payload: unknown) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }

  private has(event: string) {
    return (this.listeners.get(event)?.size ?? 0) > 0;
  }

  private start() {
    if (this.timer || typeof window === 'undefined') return;
    this.timer = setInterval(() => void this.tick(), POLL_MS);
  }

  private async tick() {
    if (this.busy || (typeof document !== 'undefined' && document.hidden)) return;
    this.busy = true;
    try {
      await this.pollRooms();
      await this.pollJobList();
    } finally {
      this.busy = false;
    }
  }

  private async pollRooms() {
    for (const jobId of Array.from(this.rooms)) {
      try {
        if (this.has('job-status-changed')) {
          const { data } = await api.get(`/jobs/${jobId}`);
          const signature = JSON.stringify(data);
          if (this.jobSignatures.get(jobId) !== signature) {
            this.jobSignatures.set(jobId, signature);
            this.fire('job-status-changed', data);
          }
        }
        if (this.has('message')) {
          const { data } = await api.get(`/messages/job/${jobId}`);
          const seen = this.seenMessages.get(jobId) ?? new Set<string>();
          this.seenMessages.set(jobId, seen);
          for (const message of data as Array<{ id: string }>) {
            if (!seen.has(message.id)) {
              seen.add(message.id);
              this.fire('message', message);
            }
          }
        }
        if (this.has('location-updated')) {
          const { data } = await api.get(`/location/job/${jobId}`);
          const seen = this.seenLocations.get(jobId) ?? new Set<string>();
          this.seenLocations.set(jobId, seen);
          const fresh = (data as Array<{ id?: string; timestamp: string; latitude: number; longitude: number }>)
            .filter((update) => !seen.has(update.id ?? update.timestamp))
            .reverse(); // the API returns newest first
          for (const update of fresh) {
            seen.add(update.id ?? update.timestamp);
            this.fire('location-updated', { ...update, jobId });
          }
        }
      } catch {
        // Offline or the job is gone: try again next tick.
      }
    }
  }

  // Lists and dashboards: refresh when the user's jobs change, and announce
  // jobs that newly appeared (the "new request for you" notice).
  private async pollJobList() {
    const wantsList = this.has('job-status-changed') || this.has('job-assigned') || this.has('job-available');
    if (!wantsList || this.rooms.size > 0) return;
    try {
      const { data } = await api.get('/jobs');
      const jobs = data as Array<{ id: string; status: string; updatedAt?: string }>;
      const signature = jobs.map((job) => `${job.id}:${job.status}:${job.updatedAt ?? ''}`).join('|');
      const ids = new Set(jobs.map((job) => job.id));
      const baseline = this.knownJobIds === null;
      if (!baseline && this.listSignature !== signature) {
        for (const job of jobs) {
          if (!this.knownJobIds!.has(job.id)) {
            this.fire('job-assigned', job);
            this.fire('job-available', job);
          }
        }
        this.fire('job-status-changed', {});
      }
      this.knownJobIds = ids;
      this.listSignature = signature;
    } catch {
      // try again next tick
    }
  }
}

let socket: Socket | null = null;
let socketToken: string | null = null;

const usePolling = () => {
  if (process.env.NEXT_PUBLIC_REALTIME === 'polling') return true;
  if (process.env.NEXT_PUBLIC_SOCKET_URL) return false;
  return typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
};

export const getSocket = (): Socket => {
  const token = localStorage.getItem('token');
  // A socket authenticates once, at connect time. If the user logged out or
  // switched accounts, drop the old connection so rooms match the new user.
  if (socket && socketToken !== token) {
    disconnectSocket();
  }
  if (!socket) {
    socketToken = token;
    if (usePolling()) {
      socket = new PollingSocket() as unknown as Socket;
    } else {
      const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';
      socket = io(socketUrl, {
        transports: ['websocket'],
        auth: { token },
      });
    }
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  socketToken = null;
};
