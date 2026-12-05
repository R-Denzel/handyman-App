// How often each kind of live data is checked when polling is the transport.
// Everything is in milliseconds. Tune here; nothing else needs to change.

export const POLL = {
  // A job someone is viewing. Fast while a request waits for a handyman to
  // answer, a little slower once work is under way. Finished jobs are not polled.
  job: { PENDING: 4000, ACCEPTED: 5000, IN_PROGRESS: 6000 } as Record<string, number>,
  // Chat is a conversation, so it is the quickest. Only polled while chat is open.
  messages: 3000,
  // The handyman's shared position, only while a trip is being shared.
  location: 5000,
  // The jobs list. A handyman waiting for work needs new requests quickly.
  list: { HANDYMAN: 5000, CUSTOMER: 8000 } as Record<string, number>,
};

// Polling stops while the tab is hidden and resumes as soon as it is visible
// again. After this long with no touch, click or key press, intervals are
// multiplied so an idle open tab costs the server very little.
export const IDLE_AFTER_MS = 2 * 60 * 1000;
export const IDLE_MULTIPLIER = 4;

// After errors, wait longer each time (base x 2^failures), up to this.
export const MAX_BACKOFF_MS = 60 * 1000;
// Spread requests from many clients so they don't arrive in lockstep.
export const JITTER = 0.15;

export const TERMINAL_STATUSES = ['COMPLETED', 'CANCELLED', 'REJECTED'];
