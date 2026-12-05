// Kept so screens can keep importing '@/lib/socket'. The real code lives in lib/realtime.
export { getSocket, disconnectSocket } from './realtime';
export type { RealtimeClient } from './realtime/types';
