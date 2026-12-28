import express from 'express';
import prisma from '../config/database.js';
import { authenticate, requireTerms } from '../middleware/auth.js';
import { findObjectionable } from '../services/contentFilter.js';
import { isBlockedPair } from '../services/safety.js';
import { publishMessage } from '../services/realtime.js';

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

    // Polling clients pass ?after=<ISO time> to fetch only newer messages.
    const after = req.query.after ? new Date(String(req.query.after)) : null;
    const messages = await prisma.message.findMany({
      where: { jobId, ...(after && !Number.isNaN(after.getTime()) ? { createdAt: { gt: after } } : {}) },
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
router.post('/', authenticate, requireTerms, async (req, res) => {
  try {
    const { jobId, content } = req.body;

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

    const otherId = job.customerId === req.user.id ? job.handymanId : job.customerId;
    if (await isBlockedPair(req.user.id, otherId)) {
      return res.status(403).json({ code: 'BLOCKED', error: 'You can no longer message each other.' });
    }
    if (findObjectionable(content)) {
      return res.status(400).json({ code: 'OBJECTIONABLE', error: 'This message has language that is not allowed on HandyMan. Please reword it.' });
    }

    const message = await prisma.message.create({
      data: {
        jobId,
        senderId: req.user.id,
        content: content.trim(),
        type: 'TEXT',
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

    publishMessage(req, jobId, req.user.id, message);
    res.status(201).json(message);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


