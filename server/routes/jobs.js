import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { findNearbyHandymen } from '../services/locationService.js';
import { categorizeIssue } from '../services/aiService.js';

const router = express.Router();

// Service category minimum prices (in dollars)
const SERVICE_MIN_PRICES = {
  PLUMBING: 50,
  ELECTRICAL: 60,
  CARPENTRY: 45,
  PAINTING: 40,
  APPLIANCE_REPAIR: 55,
  HVAC: 70,
  GENERAL: 35,
};

// Create job request
router.post('/', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { description, latitude, longitude, address } = req.body;

    if (!description || !latitude || !longitude) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Categorize issue using AI
    const category = await categorizeIssue(description);
    const basePrice = SERVICE_MIN_PRICES[category] || SERVICE_MIN_PRICES.GENERAL;

    // Create job
    const job = await prisma.job.create({
      data: {
        customerId: req.user.id,
        description,
        category,
        latitude,
        longitude,
        address: address || '',
        basePrice,
        status: 'PENDING',
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    res.status(201).json(job);
  } catch (error) {
    console.error('Job creation error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get nearby handymen for a job
router.get('/:jobId/handymen', authenticate, async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.customerId !== req.user.id && job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Find nearby handymen
    const handymen = await findNearbyHandymen(
      prisma,
      job.latitude,
      job.longitude,
      job.category,
      10 // 10km radius
    );

    res.json(handymen);
  } catch (error) {
    console.error('Get handymen error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Accept job
router.post('/:jobId/accept', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.status !== 'PENDING') {
      return res.status(400).json({ error: 'Job is not available' });
    }

    if (job.handymanId) {
      return res.status(400).json({ error: 'Job already accepted' });
    }

    // Update job
    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        handymanId: req.user.id,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    res.json(updatedJob);
  } catch (error) {
    console.error('Accept job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Reject job
router.post('/:jobId/reject', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Update job status
    await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'REJECTED',
        handymanId: null,
      },
    });

    res.json({ message: 'Job rejected' });
  } catch (error) {
    console.error('Reject job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Start job
router.post('/:jobId/start', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (job.status !== 'ACCEPTED') {
      return res.status(400).json({ error: 'Job must be accepted first' });
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    res.json(updatedJob);
  } catch (error) {
    console.error('Start job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Request price extension
router.post('/:jobId/request-extension', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { extensionPrice } = req.body;

    if (!extensionPrice || extensionPrice <= 0) {
      return res.status(400).json({ error: 'Invalid extension price' });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        extensionPrice,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    res.json(updatedJob);
  } catch (error) {
    console.error('Request extension error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Approve price extension
router.post('/:jobId/approve-extension', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.customerId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!job.extensionPrice) {
      return res.status(400).json({ error: 'No extension requested' });
    }

    const finalPrice = job.basePrice + job.extensionPrice;

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        finalPrice,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    res.json(updatedJob);
  } catch (error) {
    console.error('Approve extension error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Complete job
router.post('/:jobId/complete', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const finalPrice = job.finalPrice || job.basePrice;

    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        finalPrice,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    // Update handyman stats
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        totalJobs: { increment: 1 },
      },
    });

    res.json(updatedJob);
  } catch (error) {
    console.error('Complete job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's jobs
router.get('/', authenticate, async (req, res) => {
  try {
    const { status } = req.query;
    const where = {
      OR: [
        { customerId: req.user.id },
        { handymanId: req.user.id },
      ],
    };

    if (status) {
      where.status = status;
    }

    const jobs = await prisma.job.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(jobs);
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single job
router.get('/:jobId', authenticate, async (req, res) => {
  try {
    const { jobId } = req.params;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
          },
        },
      },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.customerId !== req.user.id && job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(job);
  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


