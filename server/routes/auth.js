import express from 'express';
import bcrypt from 'bcryptjs';
import { accessToken } from '../services/tokens.js';
import prisma from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import { z } from 'zod';

const router = express.Router();

// Register
router.post('/register', validate(z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()), password: z.string().min(8).max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be at most 72 UTF-8 bytes'), name: z.string().trim().min(2).max(100), phone: z.string().trim().max(30).optional(), role: z.enum(['CUSTOMER', 'HANDYMAN']), latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional(), address: z.string().trim().max(500).optional() })), async (req, res) => {
  try {
    const { email, password, name, phone, role, latitude, longitude, address } = req.body;

    if (!email || !password || !name || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!['CUSTOMER', 'HANDYMAN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        name,
        phone,
        role,
        serviceCategories: [],
        latitude,
        longitude,
        address,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        avatar: true,
      },
    });

    // Generate token
    const token = accessToken({ id: user.id, password: hashedPassword });

    res.status(201).json({
      user,
      token,
    });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'User already exists' });
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
router.post('/login', validate(z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()), password: z.string().min(1).max(72) })), async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate token
    const token = accessToken(user);

    const { password: _, ...userWithoutPassword } = user;

    res.json({
      user: userWithoutPassword,
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get current user
router.get('/me', authenticate, async (req, res) => {
  res.json({ user: req.user });
});

// Update user location
router.put('/location', authenticate, validate(z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), address: z.string().trim().max(500).optional() })), async (req, res) => {
  try {
    const { latitude, longitude, address } = req.body;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { latitude, longitude, address },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        address: true,
      },
    });

    res.json(user);
  } catch (error) {
    console.error('Location update error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;


