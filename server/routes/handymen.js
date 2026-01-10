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
router.put('/:id', authenticate, authorize('HANDYMAN'), async (req, res) => {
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


