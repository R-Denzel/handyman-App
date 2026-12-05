// The small surface the screens use. Socket.IO's Socket satisfies it, and so
// does the polling client, so a screen never knows which transport it has.
// To add Ably, Pusher or similar, write a class with these methods and pick it
// in realtime/index.ts. No screen changes.

export type Listener = (...args: any[]) => void;

export interface RealtimeClient {
  connected: boolean;
  on(event: string, listener: Listener): unknown;
  off(event: string, listener?: Listener): unknown;
  emit(event: string, ...args: any[]): unknown;
  disconnect(): unknown;
}

/**
 * Events screens can listen for:
 *  - job-status-changed  (job)      a job changed, payload is the job
 *  - job-assigned        (job)      a job was sent to this user
 *  - job-available       (job)      a new job near this handyman
 *  - message             (message)  a chat message from the other person
 *  - location-updated    (position) the handyman's shared position
 * Rooms: emit('join-job', id) / emit('leave-job', id) to follow a job.
 */
