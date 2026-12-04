import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// Trip sharing is opt-in by the handyman, only while a job is ACCEPTED
// (travelling to the customer), and ends automatically after this window,
// when the job starts, or when the handyman stops it.
export const TRIP_SHARING_WINDOW_MS = 2 * 60 * 60 * 1000;

const isSharingActive = (job) =>
  job.status === 'ACCEPTED' &&
  job.tripSharingExpiresAt !== null &&
  job.tripSharingExpiresAt > new Date();

const jobInclude = {
  customer: { select: { id: true, name: true, email: true, phone: true, avatar: true } },
  handyman: { select: { id: true, name: true, email: true, phone: true, avatar: true } },
};

async function loadOwnJob(req, res) {
  const job = await prisma.job.findUnique({ where: { id: req.params.jobId } });
  if (!job || job.handymanId !== req.user.id) {
    res.status(403).json({ error: 'Access denied' });
    return null;
  }
  return job;
}

// Start sharing the trip location (Handyman, accepted job only)
router.post('/job/:jobId/share/start', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const job = await loadOwnJob(req, res);
    if (!job) return;
    if (job.status !== 'ACCEPTED') {
      return res.status(400).json({ error: 'You can share your trip only after accepting and before starting the job' });
    }

    const now = new Date();
    const updatedJob = await prisma.job.update({
      where: { id: job.id },
      data: {
        tripSharingStartedAt: now,
        tripSharingExpiresAt: new Date(now.getTime() + TRIP_SHARING_WINDOW_MS),
      },
      include: jobInclude,
    });

    req.app.get('io')?.to(`job:${job.id}`).emit('job-status-changed', updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Start trip sharing error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Stop sharing the trip location (Handyman)
router.post('/job/:jobId/share/stop', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const job = await loadOwnJob(req, res);
    if (!job) return;

    const updatedJob = await stopTripSharing(prisma, job.id, jobInclude);
    req.app.get('io')?.to(`job:${job.id}`).emit('job-status-changed', updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Stop trip sharing error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Ends sharing and deletes the trip's stored positions.
export async function stopTripSharing(db, jobId, include) {
  const [, job] = await db.$transaction([
    db.locationUpdate.deleteMany({ where: { jobId } }),
    db.job.update({
      where: { id: jobId },
      data: { tripSharingExpiresAt: new Date() },
      include,
    }),
  ]);
  return job;
}

// Update handyman location (only while sharing is active)
router.post('/job/:jobId/update', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({ error: 'Missing coordinates' });
    }

    const job = await loadOwnJob(req, res);
    if (!job) return;

    if (!isSharingActive(job)) {
      return res.status(409).json({ error: 'Trip sharing is off for this job' });
    }

    const locationUpdate = await prisma.locationUpdate.create({
      data: { jobId: job.id, latitude, longitude },
    });

    req.app.get('io')?.to(`job:${job.id}`).emit('location-updated', locationUpdate);
    res.json(locationUpdate);
  } catch (error) {
    console.error('Location update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get location updates for a job (empty unless sharing is active)
router.get('/job/:jobId', authenticate, async (req, res) => {
  try {
    const job = await prisma.job.findUnique({ where: { id: req.params.jobId } });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.customerId !== req.user.id && job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!isSharingActive(job)) {
      return res.json([]);
    }

    const updates = await prisma.locationUpdate.findMany({
      where: { jobId: job.id, timestamp: { gte: job.tripSharingStartedAt ?? new Date(0) } },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });

    res.json(updates);
  } catch (error) {
    console.error('Get location updates error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
