// The one place the server pushes live events to clients.
//
// Today these go out over Socket.IO when a long-running server hosts it. On
// serverless hosts (Vercel) there is no socket server, so these calls do
// nothing and the client polls the REST endpoints instead (see
// client/lib/realtime). To move to Ably, Pusher or similar later, change only
// the functions below: routes never touch Socket.IO directly.
import { sanitizeJob } from './reviewPrivacy.js';

const io = (req) => req.app.get('io') || null;

/** Tell everyone viewing a job that it changed. */
export function publishJobUpdate(req, job) {
  io(req)?.to(`job:${job.id}`).emit('job-status-changed', sanitizeJob(job));
}

/** Tell one user a job was sent to them. */
export function publishJobAssigned(req, userId, job) {
  io(req)?.to(`user:${userId}`).emit('job-assigned', sanitizeJob(job));
}

/** Tell one user a new job is available near them. */
export function publishJobAvailable(req, userId, job) {
  io(req)?.to(`user:${userId}`).emit('job-available', sanitizeJob(job));
}

/** A chat message, sent to everyone in the job except the sender. */
export function publishMessage(req, jobId, senderId, message) {
  io(req)?.to(`job:${jobId}`).except(`user:${senderId}`).emit('message', message);
}

/** A trip-sharing position for a job. */
export function publishLocation(req, jobId, update) {
  io(req)?.to(`job:${jobId}`).emit('location-updated', update);
}
