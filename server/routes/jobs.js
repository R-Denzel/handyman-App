import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize, requireTerms } from '../middleware/auth.js';
import { calculateDistance, findNearbyHandymen, toPublicProvider } from '../services/locationService.js';
import { hideReviews, sanitizeJob } from '../services/reviewPrivacy.js';
import { publishJobUpdate, publishJobAssigned, publishJobAvailable, removeFromJobRoom } from '../services/realtime.js';
import { findObjectionable } from '../services/contentFilter.js';
import { blockedUserIds, isBlockedPair } from '../services/safety.js';
import { categorizeIssue } from '../services/aiService.js';

const router = express.Router();
router.use(hideReviews);

// Fallback minimum fees in UGX, used only when a category has no row in
// service_category_configs (seed it with `npm run prisma:seed`).
// Placeholders, not validated market rates.
const SERVICE_MIN_PRICES = {
  PLUMBING: 50000,
  ELECTRICAL: 60000,
  CARPENTRY: 45000,
  PAINTING: 40000,
  APPLIANCE_REPAIR: 55000,
  HVAC: 70000,
  TILING: 45000,
  TAILORING: 20000,
  GENERAL: 35000,
};

const SERVICE_CATEGORIES = Object.keys(SERVICE_MIN_PRICES);

function emitJobUpdate(req, job) {
  publishJobUpdate(req, job);
}

// Suggest a service category for a description. The customer confirms or changes it.
router.post('/suggest-category', authenticate, authorize('CUSTOMER'), async (req, res) => {
  const { description } = req.body;
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'Describe the problem first' });
  }
  try {
    const category = await categorizeIssue(description.trim().slice(0, 1000), { allowAi: req.user.aiSuggestions });
    res.json({ category: SERVICE_CATEGORIES.includes(category) ? category : 'GENERAL' });
  } catch (error) {
    console.error('Category suggestion error:', error);
    res.json({ category: 'GENERAL' });
  }
});

// Create job request
router.post('/', authenticate, authorize('CUSTOMER'), requireTerms, async (req, res) => {
  try {
    const { description, latitude, longitude, address, category: chosenCategory } = req.body;

    if (chosenCategory !== undefined && chosenCategory !== null && !SERVICE_CATEGORIES.includes(chosenCategory)) {
      return res.status(400).json({ error: 'Choose a valid service category' });
    }

    if (
      typeof description !== 'string' ||
      !description.trim() ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (address !== undefined && typeof address !== 'string') {
      return res.status(400).json({ error: 'Address must be text' });
    }

    if (findObjectionable(description) || findObjectionable(address)) {
      return res.status(400).json({ error: 'Your request has language that is not allowed on HandyMan. Please reword it.' });
    }

    // Use the customer's chosen category; otherwise suggest one from the description.
    const category = chosenCategory || await categorizeIssue(description, { allowAi: req.user.aiSuggestions });
    const categoryConfig = await prisma.serviceCategoryConfig.findUnique({ where: { category } });
    const basePrice = categoryConfig?.minPrice ?? SERVICE_MIN_PRICES[category] ?? SERVICE_MIN_PRICES.GENERAL;

    // Create job
    const job = await prisma.job.create({
      data: {
        customerId: req.user.id,
        description: description.trim(),
        category,
        latitude,
        longitude,
        address: address?.trim() || '',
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
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    findNearbyHandymen(prisma, job.latitude, job.longitude, job.category, 10)
      .then(async (handymen) => {
        const blocked = await blockedUserIds(req.user.id);
        handymen.filter((handyman) => !blocked.has(handyman.id)).forEach((handyman) => publishJobAvailable(req, handyman.id, job));
      })
      .catch((error) => console.error('Job availability notification failed:', error));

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

    if (job.customerId !== req.user.id) {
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

    const blocked = await blockedUserIds(req.user.id);
    res.json(handymen.filter((handyman) => !blocked.has(handyman.id)).map(toPublicProvider));
  } catch (error) {
    console.error('Get handymen error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Assign a nearby handyman to a pending job.
router.post('/:jobId/assign', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { handymanId } = req.body;
    const job = await prisma.job.findUnique({ where: { id: jobId } });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.customerId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (job.status !== 'PENDING' || job.handymanId) {
      return res.status(409).json({ error: 'This job is no longer available for assignment' });
    }

    const nearbyHandymen = await findNearbyHandymen(
      prisma,
      job.latitude,
      job.longitude,
      job.category,
      10
    );
    if (!nearbyHandymen.some((handyman) => handyman.id === handymanId) || await isBlockedPair(req.user.id, handymanId)) {
      return res.status(404).json({ error: 'This handyman is unavailable or does not provide this service' });
    }

    const assignment = await prisma.job.updateMany({
      where: { id: jobId, customerId: req.user.id, status: 'PENDING', handymanId: null },
      data: { handymanId },
    });

    if (assignment.count === 0) {
      return res.status(409).json({ error: 'This job has already been assigned' });
    }

    const updatedJob = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: { select: { id: true, name: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
        handyman: { select: { id: true, name: true, phone: true, avatar: true, rating: true, ratingCount: true } },
      },
    });

    emitJobUpdate(req, updatedJob);
    publishJobAssigned(req, handymanId, updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Assign handyman error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:jobId/cancel', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const updated = await prisma.job.updateMany({
      where: {
        id: jobId,
        customerId: req.user.id,
        status: 'PENDING',
      },
      data: { status: 'CANCELLED' },
    });

    if (updated.count === 0) {
      const job = await prisma.job.findUnique({ where: { id: jobId } });
      if (!job) return res.status(404).json({ error: 'Job not found' });
      if (job.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
      return res.status(409).json({ error: 'Only pending jobs can be cancelled' });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: { select: { id: true, name: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
        handyman: { select: { id: true, name: true, phone: true, avatar: true, rating: true, ratingCount: true } },
      },
    });

    emitJobUpdate(req, job);
    res.json(job);
  } catch (error) {
    console.error('Cancel job error:', error);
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

    if (!req.user.isAvailable || !req.user.serviceCategories.includes(job.category)) {
      return res.status(403).json({ error: 'Update your availability and services before accepting this job' });
    }

    if (job.handymanId && job.handymanId !== req.user.id) {
      return res.status(409).json({ error: 'Job is assigned to another handyman' });
    }

    if (await isBlockedPair(req.user.id, job.customerId)) {
      return res.status(409).json({ error: 'Job is no longer available' });
    }

    const accepted = await prisma.job.updateMany({
      where: { id: jobId, status: 'PENDING', OR: [{ handymanId: null }, { handymanId: req.user.id }] },
      data: {
        handymanId: req.user.id,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    if (accepted.count === 0) {
      return res.status(409).json({ error: 'Job is no longer available' });
    }

    const updatedJob = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    emitJobUpdate(req, updatedJob);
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

    if (job.handymanId !== req.user.id || job.status !== 'PENDING') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const released = await prisma.job.updateMany({
      where: { id: jobId, handymanId: req.user.id, status: 'PENDING' },
      data: {
        status: 'PENDING',
        handymanId: null,
      },
    });

    if (released.count === 0) {
      return res.status(409).json({ error: 'Job is no longer assigned to you' });
    }

    const updatedJob = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: { select: { id: true, name: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
        handyman: { select: { id: true, name: true, phone: true, avatar: true, rating: true, ratingCount: true } },
      },
    });
    removeFromJobRoom(req, job.id, req.user.id);
    emitJobUpdate(req, updatedJob);
    res.json(updatedJob);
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
        // Arriving ends the trip: stop any location sharing.
        ...(job.tripSharingExpiresAt && job.tripSharingExpiresAt > new Date()
          ? { tripSharingExpiresAt: new Date() }
          : {}),
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    await prisma.locationUpdate.deleteMany({ where: { jobId } });
    emitJobUpdate(req, updatedJob);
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

    if (!Number.isFinite(extensionPrice) || extensionPrice <= 0) {
      return res.status(400).json({ error: 'Invalid extension price' });
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job || job.handymanId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (job.status !== 'IN_PROGRESS' || job.finalPrice !== null) {
      return res.status(400).json({ error: 'A price extension cannot be requested for this job' });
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
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    emitJobUpdate(req, updatedJob);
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

    if (!job.extensionPrice || job.status !== 'IN_PROGRESS' || job.finalPrice !== null) {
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
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    emitJobUpdate(req, updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Approve extension error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Decline a requested price extension (Customer). The handyman can request a new amount.
router.post('/:jobId/decline-extension', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const declined = await prisma.job.updateMany({
      where: {
        id: jobId,
        customerId: req.user.id,
        status: 'IN_PROGRESS',
        extensionPrice: { not: null },
        finalPrice: null,
      },
      data: { extensionPrice: null },
    });

    if (declined.count === 0) {
      const job = await prisma.job.findUnique({ where: { id: jobId } });
      if (!job || job.customerId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }
      return res.status(400).json({ error: 'No extension requested' });
    }

    const updatedJob = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
        handyman: { select: { id: true, name: true, email: true, phone: true, avatar: true } },
      },
    });

    emitJobUpdate(req, updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Decline extension error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Rate and review a completed job (Customer, once per job).
router.post('/:jobId/rate', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { rating } = req.body;
    const review = typeof req.body.review === 'string' ? req.body.review.trim() : '';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5' });
    }
    if (req.body.review !== undefined && req.body.review !== null && typeof req.body.review !== 'string') {
      return res.status(400).json({ error: 'Review must be text' });
    }
    if (findObjectionable(review)) {
      return res.status(400).json({ error: 'Your review has language that is not allowed on HandyMan. Please reword it.' });
    }
    if (review.length > 1000) {
      return res.status(400).json({ error: 'Reviews must be 1,000 characters or fewer' });
    }

    const updatedJob = await prisma.$transaction(async (tx) => {
      const rated = await tx.job.updateMany({
        where: {
          id: jobId,
          customerId: req.user.id,
          status: 'COMPLETED',
          handymanId: { not: null },
          customerRating: null,
        },
        data: {
          customerRating: rating,
          customerReview: review || null,
          ratedAt: new Date(),
        },
      });
      if (rated.count === 0) return null;

      const job = await tx.job.findUnique({ where: { id: jobId } });
      const stats = await tx.job.aggregate({
        where: { handymanId: job.handymanId, customerRating: { not: null } },
        _avg: { customerRating: true },
        _count: { customerRating: true },
      });
      await tx.user.update({
        where: { id: job.handymanId },
        data: {
          rating: Math.round((stats._avg.customerRating || 0) * 10) / 10,
          ratingCount: stats._count.customerRating,
        },
      });

      return tx.job.findUnique({
        where: { id: jobId },
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
          handyman: { select: { id: true, name: true, email: true, phone: true, avatar: true, rating: true, ratingCount: true } },
        },
      });
    });

    if (!updatedJob) {
      const job = await prisma.job.findUnique({ where: { id: jobId } });
      if (!job) return res.status(404).json({ error: 'Job not found' });
      if (job.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
      if (job.customerRating !== null) return res.status(409).json({ error: 'You have already rated this job' });
      return res.status(400).json({ error: 'Only completed jobs can be rated' });
    }

    emitJobUpdate(req, updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Rate job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Rate and review the customer after a completed job (Handyman, once per job).
router.post('/:jobId/rate-customer', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { jobId } = req.params;
    const { rating } = req.body;
    const review = typeof req.body.review === 'string' ? req.body.review.trim() : '';

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5' });
    }
    if (req.body.review !== undefined && req.body.review !== null && typeof req.body.review !== 'string') {
      return res.status(400).json({ error: 'Review must be text' });
    }
    if (findObjectionable(review)) {
      return res.status(400).json({ error: 'Your review has language that is not allowed on HandyMan. Please reword it.' });
    }
    if (review.length > 1000) {
      return res.status(400).json({ error: 'Reviews must be 1,000 characters or fewer' });
    }

    const updatedJob = await prisma.$transaction(async (tx) => {
      const rated = await tx.job.updateMany({
        where: { id: jobId, handymanId: req.user.id, status: 'COMPLETED', handymanRating: null },
        data: { handymanRating: rating, handymanReview: review || null, handymanRatedAt: new Date() },
      });
      if (rated.count === 0) return null;

      const job = await tx.job.findUnique({ where: { id: jobId } });
      const stats = await tx.job.aggregate({
        where: { customerId: job.customerId, handymanRating: { not: null } },
        _avg: { handymanRating: true },
        _count: { handymanRating: true },
      });
      await tx.user.update({
        where: { id: job.customerId },
        data: {
          customerScore: Math.round((stats._avg.handymanRating || 0) * 10) / 10,
          customerScoreCount: stats._count.handymanRating,
        },
      });

      return tx.job.findUnique({
        where: { id: jobId },
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true, avatar: true, customerScore: true, customerScoreCount: true } },
          handyman: { select: { id: true, name: true, email: true, phone: true, avatar: true, rating: true, ratingCount: true } },
        },
      });
    });

    if (!updatedJob) {
      const job = await prisma.job.findUnique({ where: { id: jobId } });
      if (!job) return res.status(404).json({ error: 'Job not found' });
      if (job.handymanId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
      if (job.handymanRating !== null) return res.status(409).json({ error: 'You have already rated this customer' });
      return res.status(400).json({ error: 'Only completed jobs can be rated' });
    }

    emitJobUpdate(req, updatedJob);
    res.json(updatedJob);
  } catch (error) {
    console.error('Rate customer error:', error);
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

    if (job.status !== 'IN_PROGRESS') {
      return res.status(400).json({ error: 'Job must be in progress before it can be completed' });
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
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    await prisma.locationUpdate.deleteMany({ where: { jobId } });

    // Update handyman stats
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        totalJobs: { increment: 1 },
      },
    });

    emitJobUpdate(req, updatedJob);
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
    const validStatuses = ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED'];
    if (status && (typeof status !== 'string' || !validStatuses.includes(status))) {
      return res.status(400).json({ error: 'Invalid job status filter' });
    }
    const availableJobWhere = req.user.isAvailable && req.user.serviceCategories.length > 0
      ? {
          status: 'PENDING',
          handymanId: null,
          category: { in: req.user.serviceCategories },
          customerId: { notIn: [...await blockedUserIds(req.user.id)] },
        }
      : { id: '__no_available_jobs__' };
    const where = req.user.role === 'CUSTOMER'
      ? { customerId: req.user.id }
      : { OR: [{ handymanId: req.user.id }, availableJobWhere] };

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
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const nearbyJobs = req.user.role === 'HANDYMAN' &&
      Number.isFinite(req.user.latitude) &&
      Number.isFinite(req.user.longitude)
      ? jobs.filter((job) =>
          job.handymanId === req.user.id ||
          calculateDistance(req.user.latitude, req.user.longitude, job.latitude, job.longitude) <= 10
        ).map((job) => ({
          ...job,
          distance: calculateDistance(
            req.user.latitude,
            req.user.longitude,
            job.latitude,
            job.longitude
          ),
        }))
      : jobs;

    res.json(nearbyJobs);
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
            customerScore: true,
            customerScoreCount: true,
          },
        },
        handyman: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            avatar: true,
            customerScore: true,
            customerScoreCount: true,
          },
        },
      },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const isAvailableForHandyman = req.user.role === 'HANDYMAN' && job.status === 'PENDING' &&
      (!job.handymanId || job.handymanId === req.user.id) &&
      !(await isBlockedPair(req.user.id, job.customerId));
    if (job.customerId !== req.user.id && job.handymanId !== req.user.id && !isAvailableForHandyman) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(job);
  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


