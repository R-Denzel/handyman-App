import express from 'express';
import prisma from '../config/database.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// Get messages for a job
router.get('/job/:jobId', authenticate, async (req, res) => {
  try {
    const { jobId } = req.params;

    // Verify user has access to this job
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (
      (job.customerId !== req.user.id && job.handymanId !== req.user.id) ||
      !['ACCEPTED', 'IN_PROGRESS'].includes(job.status)
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const messages = await prisma.message.findMany({
      where: { jobId },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json(messages);
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Send message
router.post('/', authenticate, async (req, res) => {
  try {
    const { jobId, content, type = 'TEXT' } = req.body;

    if (typeof jobId !== 'string' || typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (content.trim().length > 4000) {
      return res.status(400).json({ error: 'Messages must be 4,000 characters or fewer' });
    }

    // Verify user has access to this job
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (
      (job.customerId !== req.user.id && job.handymanId !== req.user.id) ||
      !['ACCEPTED', 'IN_PROGRESS'].includes(job.status)
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const message = await prisma.message.create({
      data: {
        jobId,
        senderId: req.user.id,
        content: content.trim(),
        type,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
      },
    });

    req.app.get('io')
      ?.to(`job:${jobId}`)
      .except(`user:${req.user.id}`)
      .emit('message', message);
    res.status(201).json(message);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


