import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = express.Router();

// Get handyman profile
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const handyman = await prisma.user.findUnique({
      where: { id, role: 'HANDYMAN' },
      select: {
        id: true,
        name: true,
        phone: true,
        avatar: true,
        bio: true,
        serviceCategories: true,
        rating: true,
        totalJobs: true,
        isAvailable: true,
        latitude: true,
        longitude: true,
        address: true,
      },
    });

    if (!handyman) {
      return res.status(404).json({ error: 'Handyman not found' });
    }

    const reviews = await prisma.job.findMany({
      where: { handymanId: id, customerRating: { not: null } },
      select: {
        id: true,
        category: true,
        customerRating: true,
        customerReview: true,
        ratedAt: true,
        customer: { select: { name: true } },
      },
      orderBy: { ratedAt: 'desc' },
      take: 20,
    });
    const ratingCount = await prisma.job.count({
      where: { handymanId: id, customerRating: { not: null } },
    });

    res.json({
      ...handyman,
      ratingCount,
      reviews: reviews.map(({ customer, ...review }) => ({
        ...review,
        customerName: customer.name.split(' ')[0],
      })),
    });
  } catch (error) {
    console.error('Get handyman error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update handyman profile
router.put('/:id', authenticate, authorize('HANDYMAN'), async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const {
      name,
      phone,
      bio,
      serviceCategories,
      isAvailable,
      latitude,
      longitude,
      address,
    } = req.body;

    const validCategories = [
      'PLUMBING',
      'ELECTRICAL',
      'CARPENTRY',
      'PAINTING',
      'APPLIANCE_REPAIR',
      'HVAC',
      'TILING',
      'TAILORING',
      'GENERAL',
    ];
    if (
      serviceCategories !== undefined &&
      (!Array.isArray(serviceCategories) || serviceCategories.some((category) => !validCategories.includes(category)))
    ) {
      return res.status(400).json({ error: 'Select valid service categories' });
    }

    if (isAvailable !== undefined && typeof isAvailable !== 'boolean') {
      return res.status(400).json({ error: 'Availability must be a boolean value' });
    }

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return res.status(400).json({ error: 'Name cannot be empty' });
    }

    if (phone !== undefined && phone !== null && typeof phone !== 'string') {
      return res.status(400).json({ error: 'Enter a valid phone number' });
    }

    if (bio !== undefined && (typeof bio !== 'string' || bio.length > 1000)) {
      return res.status(400).json({ error: 'Bio must be 1,000 characters or fewer' });
    }

    if (
      (latitude !== undefined && latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== undefined && longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
    ) {
      return res.status(400).json({ error: 'Enter valid coordinates' });
    }

    const updatedHandyman = await prisma.user.update({
      where: { id },
      data: {
        name: typeof name === 'string' ? name.trim() : undefined,
        phone: typeof phone === 'string' ? phone.trim() : phone,
        bio,
        serviceCategories,
        isAvailable,
        latitude,
        longitude,
        address,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        bio: true,
        serviceCategories: true,
        rating: true,
        totalJobs: true,
        isAvailable: true,
        latitude: true,
        longitude: true,
        address: true,
      },
    });

    res.json(updatedHandyman);
  } catch (error) {
    console.error('Update handyman error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


