import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { z } from 'zod';
import { validate } from '../middleware/validation.js';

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
        avatar: true,
        bio: true,
        serviceCategories: true,
        rating: true,
        totalJobs: true,
        isAvailable: true,
      },
    });

    if (!handyman) {
      return res.status(404).json({ error: 'Handyman not found' });
    }

    res.json(handyman);
  } catch (error) {
    console.error('Get handyman error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update handyman profile
router.put('/:id', authenticate, authorize('HANDYMAN'), validate(z.object({ bio: z.string().trim().max(2000).optional(), serviceCategories: z.array(z.enum(['PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'PAINTING', 'APPLIANCE_REPAIR', 'HVAC', 'GENERAL'])).max(7).optional(), isAvailable: z.boolean().optional(), latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional(), address: z.string().trim().max(500).optional() })), async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { bio, serviceCategories, isAvailable, latitude, longitude, address } = req.body;

    const updatedHandyman = await prisma.user.update({
      where: { id },
      data: {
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


