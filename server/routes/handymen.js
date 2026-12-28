import express from 'express';
import prisma from '../config/database.js';
import { authenticate, authorize, requireTerms } from '../middleware/auth.js';
import { findObjectionable } from '../services/contentFilter.js';
import { blockedUserIds } from '../services/safety.js';
import { findNearbyHandymen, toPublicProvider } from '../services/locationService.js';

const CATEGORIES = ['PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'PAINTING', 'APPLIANCE_REPAIR', 'HVAC', 'TILING', 'TAILORING', 'GENERAL'];

const router = express.Router();

// Available handymen near a point, for the customer's map.
// Positions are approximate and addresses/phones are never included.
router.get('/nearby', authenticate, authorize('CUSTOMER'), async (req, res) => {
  try {
    const latitude = Number(req.query.lat);
    const longitude = Number(req.query.lng);
    const radiusKm = Math.min(Math.max(Number(req.query.radius) || 10, 1), 25);
    const { category } = req.query;

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return res.status(400).json({ error: 'Valid lat and lng are required' });
    }
    if (category !== undefined && !CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    const handymen = await findNearbyHandymen(prisma, latitude, longitude, category || null, radiusKm);
    const blocked = await blockedUserIds(req.user.id);
    const results = handymen.filter((handyman) => !blocked.has(handyman.id)).slice(0, 50).map(toPublicProvider);

    res.json(results);
  } catch (error) {
    console.error('Nearby handymen error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get handyman profile. Contact details and exact position are left out: the
// customer gets a phone number only through an accepted job.
router.get('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const handyman = await prisma.user.findUnique({
      where: { id, role: 'HANDYMAN', deletedAt: null },
      select: {
        id: true,
        name: true,
        avatar: true,
        bio: true,
        serviceCategories: true,
        rating: true,
        ratingCount: true,
        totalJobs: true,
        isAvailable: true,
      },
    });

    if (!handyman) {
      return res.status(404).json({ error: 'Handyman not found' });
    }

    // Reviews are private: only the average and how many there are.
    res.json(handyman);
  } catch (error) {
    console.error('Get handyman error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update handyman profile
router.put('/:id', authenticate, authorize('HANDYMAN'), requireTerms, async (req, res) => {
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

    if (findObjectionable(name) || findObjectionable(bio)) {
      return res.status(400).json({ error: 'Your name or bio contains language that is not allowed on HandyMan.' });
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


