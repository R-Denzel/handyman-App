import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import { z } from 'zod';

const router = express.Router();

// Update handyman location (for tracking)
router.post('/job/:jobId/update', authenticate, authorize('HANDYMAN'), validate(z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { latitude, longitude } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'Missing coordinates' });
    }

    // Verify job access
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!['ACCEPTED', 'IN_PROGRESS'].includes(job.status)) {
      return res.status(400).json({ error: 'Job not in trackable state' });
    }

    // Create location update
    const locationUpdate = await prisma.locationUpdate.create({
      data: {
        jobId,
        latitude,
        longitude,
      },
    });

    req.app.get('io').to(`job:${jobId}`).emit('location-updated', { ...locationUpdate, jobId });
    res.json(locationUpdate);
  } catch (error) {
    console.error('Location update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get location updates for a job
router.get('/job/:jobId', authenticate, async (req, res) => {
  try {
    const { jobId } = req.params;

    // Verify job access
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.customerId !== req.user.id && job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updates = await prisma.locationUpdate.findMany({
      where: { jobId },
      orderBy: { timestamp: 'desc' },
      take: 100, // Last 100 updates
    });

    res.json(updates);
  } catch (error) {
    console.error('Get location updates error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


