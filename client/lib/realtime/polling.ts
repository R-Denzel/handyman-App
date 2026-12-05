import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { IDLE_AFTER_MS, IDLE_MULTIPLIER, JITTER, MAX_BACKOFF_MS, POLL, TERMINAL_STATUSES } from './config';
import type { Listener, RealtimeClient } from './types';

// Polling transport. It watches only what the open screens listen for:
//  - each topic is one request, shared by every component that wants it
//  - a topic stops the moment nobody listens (the screen closed)
//  - nothing runs while the tab is hidden; everything refreshes on return
//  - idle tabs slow down; errors back off; terminal jobs are not polled
//  - one request at a time per topic, so slow responses never pile up

type Topic = {
  key: string;
  kind: 'job' | 'msg' | 'loc' | 'list';
  jobId?: string;
  timer: ReturnType<typeof setTimeout> | null;
  inFlight: boolean;
  failures: number;
  stopped: boolean;
};

export class PollingClient implements RealtimeClient {
  connected = true;

  private listeners = new Map<string, Set<Listener>>();
  private rooms = new Set<string>();
  private topics = new Map<string, Topic>();

  // What we last saw, to emit only real changes.
  private jobSignature = new Map<string, string>();
  private jobStatus = new Map<string, string>();
  private lastMessageAt = new Map<string, string>();
  private seenLocations = new Map<string, Set<string>>();
  private listSignature: string | null = null;
  private knownJobIds: Set<string> | null = null;

  private lastActivity = Date.now();
  private watching = false;

  // --- RealtimeClient ---

  on(event: string, listener: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    this.watchPage();
    this.sync();
    return this;
  }

  off(event: string, listener?: Listener) {
    if (listener) this.listeners.get(event)?.delete(listener);
    else this.listeners.delete(event);
    this.sync();
    return this;
  }

  emit(event: string, jobId?: string) {
    if (event === 'join-job' && typeof jobId === 'string') this.rooms.add(jobId);
    if (event === 'leave-job' && typeof jobId === 'string') this.rooms.delete(jobId);
    this.sync();
    return this;
  }

  disconnect() {
    this.topics.forEach((topic) => this.stop(topic));
    this.topics.clear();
    this.listeners.clear();
    this.rooms.clear();
    this.unwatchPage();
  }

  // --- Which topics are wanted right now ---

  private has(event: string) {
    return (this.listeners.get(event)?.size ?? 0) > 0;
  }

  private fire(event: string, payload: unknown) {
    this.listeners.get(event)?.forEach((listener) => listener(payload));
  }

  private sync() {
    const wanted = new Map<string, Omit<Topic, 'timer' | 'inFlight' | 'failures' | 'stopped'>>();
    for (const jobId of Array.from(this.rooms)) {
      if (this.has('job-status-changed')) wanted.set(`job:${jobId}`, { key: `job:${jobId}`, kind: 'job', jobId });
      if (this.has('message')) wanted.set(`msg:${jobId}`, { key: `msg:${jobId}`, kind: 'msg', jobId });
      if (this.has('location-updated')) wanted.set(`loc:${jobId}`, { key: `loc:${jobId}`, kind: 'loc', jobId });
    }
    const listWanted =
      this.has('job-assigned') || this.has('job-available') || (this.has('job-status-changed') && this.rooms.size === 0);
    if (listWanted) wanted.set('list', { key: 'list', kind: 'list' });

    for (const [key, topic] of Array.from(this.topics)) {
      if (!wanted.has(key)) {
        this.stop(topic);
        this.topics.delete(key);
      }
    }
    for (const [key, spec] of Array.from(wanted)) {
      if (!this.topics.has(key)) {
        const topic: Topic = { ...spec, timer: null, inFlight: false, failures: 0, stopped: false };
        this.topics.set(key, topic);
        // The screen loads its own data when it opens, so the first check
        // waits one interval instead of repeating that request right away.
        this.schedule(topic);
      }
    }
  }

  // --- Scheduling ---

  private baseInterval(topic: Topic): number | null {
    const role = useAuthStore.getState().user?.role === 'HANDYMAN' ? 'HANDYMAN' : 'CUSTOMER';
    const status = topic.jobId ? this.jobStatus.get(topic.jobId) : undefined;
    switch (topic.kind) {
      case 'job':
        return status && TERMINAL_STATUSES.includes(status) ? null : POLL.job[status ?? 'PENDING'] ?? POLL.job.ACCEPTED;
      case 'msg':
        // The messages endpoint only allows active jobs.
        return status && !['ACCEPTED', 'IN_PROGRESS'].includes(status) ? null : POLL.messages;
      case 'loc':
        // Positions are shared only between accepting a job and starting it.
        return status && status !== 'ACCEPTED' ? null : POLL.location;
      case 'list':
        return POLL.list[role];
    }
  }

  private nextDelay(topic: Topic): number | null {
    const base = this.baseInterval(topic);
    if (base === null) return null;
    const idle = Date.now() - this.lastActivity > IDLE_AFTER_MS ? IDLE_MULTIPLIER : 1;
    const backoff = 2 ** Math.min(topic.failures, 6);
    const delay = Math.min(base * idle * backoff, Math.max(MAX_BACKOFF_MS, base * idle));
    return delay * (1 + (Math.random() * 2 - 1) * JITTER);
  }

  private schedule(topic: Topic, delay = this.nextDelay(topic)) {
    if (topic.timer) clearTimeout(topic.timer);
    topic.timer = null;
    if (topic.stopped || delay === null) return; // finished jobs wait for a kick
    topic.timer = setTimeout(() => void this.run(topic), delay);
  }

  private stop(topic: Topic) {
    topic.stopped = true;
    if (topic.timer) clearTimeout(topic.timer);
    topic.timer = null;
  }

  /** Re-check topics that went quiet (e.g. chat becomes allowed once a job is accepted). */
  private wake(jobId: string) {
    for (const topic of Array.from(this.topics.values())) {
      if (topic.jobId === jobId && !topic.timer && !topic.inFlight && !topic.stopped) this.schedule(topic, 0);
    }
  }

  private async run(topic: Topic) {
    topic.timer = null;
    if (topic.stopped || topic.inFlight) return;
    if (typeof document !== 'undefined' && document.hidden) return; // resumed by visibilitychange
    // Status may have become known since this check was scheduled.
    if (this.baseInterval(topic) === null) return;
    topic.inFlight = true;
    try {
      await this.fetchTopic(topic);
      topic.failures = 0;
    } catch (error: any) {
      const status = error?.response?.status;
      if (status === 401 || status === 403 || status === 404) {
        // Not allowed, or gone: stop quietly. Screens handle their own errors.
        topic.failures = 0;
        topic.inFlight = false;
        return;
      }
      topic.failures += 1;
    }
    topic.inFlight = false;
    this.schedule(topic);
  }

  // --- What each topic asks, and the event it turns into ---

  private async fetchTopic(topic: Topic) {
    const jobId = topic.jobId!;
    switch (topic.kind) {
      case 'job': {
        const { data } = await api.get(`/jobs/${jobId}`);
        this.jobStatus.set(jobId, data.status);
        const signature = JSON.stringify(data);
        if (this.jobSignature.get(jobId) !== signature) {
          this.jobSignature.set(jobId, signature);
          this.fire('job-status-changed', data);
          this.wake(jobId);
        }
        return;
      }
      case 'msg': {
        const after = this.lastMessageAt.get(jobId);
        const { data } = await api.get(`/messages/job/${jobId}`, { params: after ? { after } : undefined });
        const messages = data as Array<{ id: string; createdAt: string }>;
        for (const message of messages) {
          this.fire('message', message);
          this.lastMessageAt.set(jobId, message.createdAt);
        }
        return;
      }
      case 'loc': {
        const { data } = await api.get(`/location/job/${jobId}`);
        const seen = this.seenLocations.get(jobId) ?? new Set<string>();
        this.seenLocations.set(jobId, seen);
        const updates = data as Array<{ id?: string; timestamp: string }>;
        // The endpoint returns newest first; deliver oldest first.
        for (const update of [...updates].reverse()) {
          const id = update.id ?? update.timestamp;
          if (seen.has(id)) continue;
          seen.add(id);
          this.fire('location-updated', { ...update, jobId });
        }
        return;
      }
      case 'list': {
        const { data } = await api.get('/jobs');
        const jobs = data as Array<{ id: string; status: string; updatedAt?: string }>;
        const signature = jobs.map((job) => `${job.id}:${job.status}:${job.updatedAt ?? ''}`).join('|');
        if (signature === this.listSignature) return;
        if (this.knownJobIds) {
          for (const job of jobs) {
            if (!this.knownJobIds.has(job.id)) {
              this.fire('job-assigned', job); // "new request" notice
              this.fire('job-available', job);
            }
          }
        }
        this.knownJobIds = new Set(jobs.map((job) => job.id));
        this.listSignature = signature;
        this.fire('job-status-changed', {}); // tells lists to reload
        return;
      }
    }
  }

  // --- Page visibility, going online, and activity ---

  private onVisible = () => {
    if (document.hidden) return;
    // Back on the page: catch up now instead of waiting out the interval.
    this.topics.forEach((topic) => {
      if (!topic.inFlight && !topic.stopped) this.schedule(topic, 0);
    });
  };

  private onActivity = () => {
    this.lastActivity = Date.now();
  };

  private watchPage() {
    if (this.watching || typeof window === 'undefined') return;
    this.watching = true;
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onVisible);
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'scroll']) {
      window.addEventListener(type, this.onActivity, { passive: true });
    }
  }

  private unwatchPage() {
    if (!this.watching || typeof window === 'undefined') return;
    this.watching = false;
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onVisible);
    for (const type of ['pointerdown', 'keydown', 'touchstart', 'scroll']) {
      window.removeEventListener(type, this.onActivity);
    }
  }
}
