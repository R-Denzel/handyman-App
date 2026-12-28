import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'crypto';
import { rateLimit } from 'express-rate-limit';
import prisma from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../services/emailService.js';
import { TERMS_VERSION } from '../config/legal.js';
import { findObjectionable } from '../services/contentFilter.js';
import { GoogleUnavailableError, googleClientIds, verifyGoogleCredential } from '../services/googleAuth.js';

const router = express.Router();
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
});
const googleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});
const passwordResetMessage = 'If an account exists for that email, a reset link has been sent.';

const createToken = (userId) => jwt.sign(
  { userId },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
);

// Register
router.post('/register', async (req, res) => {
  try {
    const { password, phone, role, latitude, longitude, address } = req.body;
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';

    if (!email || !password || !name || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }

    if (name.length > 100) {
      return res.status(400).json({ error: 'Name must be 100 characters or fewer' });
    }

    if (!['CUSTOMER', 'HANDYMAN'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    if (findObjectionable(name)) {
      return res.status(400).json({ error: 'Please use your real name.' });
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
        latitude,
        longitude,
        address,
        ...(req.body.acceptTerms === true ? { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() } : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        avatar: true,
        termsVersion: true,
      },
    });

    // Generate token
    const token = createToken(user.id);

    res.status(201).json({
      user,
      token,
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const { password } = req.body;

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
    // (accounts created with Google have no password until they set one by reset)
    const isValid = Boolean(user.password) && await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate token
    const token = createToken(user.id);

    const { password: _, googleId: __, deletedAt: ___, ...userWithoutPassword } = user;

    res.json({
      user: userWithoutPassword,
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Lets the client show the Google button only when it is set up. Client IDs are public.
router.get('/google', (req, res) => {
  res.json({ clientId: googleClientIds()[0] ?? null });
});

// Sign in, sign up or link an existing account with a Google ID token.
// Replies 409 with a `code` when one more thing is needed from the person:
//   ROLE_REQUIRED      no account yet: send again with `role`
//   PASSWORD_REQUIRED  a password account has this email: send again with `password`
router.post('/google', googleLimiter, async (req, res) => {
  const { credential, role, password } = req.body;

  if (googleClientIds().length === 0) {
    return res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
  }
  if (typeof credential !== 'string' || !credential) {
    return res.status(400).json({ error: 'Google credential required' });
  }
  if (role !== undefined && !['CUSTOMER', 'HANDYMAN'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }

  const select = {
    id: true, email: true, name: true, role: true, phone: true, avatar: true, termsVersion: true,
  };

  try {
    const profile = await verifyGoogleCredential(credential);
    if (!profile) {
      return res.status(401).json({ error: 'Google sign-in could not be verified. Please try again.' });
    }

    let user = await prisma.user.findUnique({ where: { googleId: profile.googleId }, select });
    let created = false;

    if (!user) {
      const existing = await prisma.user.findUnique({
        where: { email: profile.email },
        select: { id: true, password: true, googleId: true },
      });

      if (existing) {
        // Registration does not verify emails, so someone else may have opened this
        // account with the person's address. Only link it to whoever knows its password.
        if (existing.googleId || !existing.password) {
          return res.status(409).json({ error: 'This email is already linked to a different Google account.' });
        }
        if (typeof password !== 'string' || !password) {
          return res.status(409).json({
            code: 'PASSWORD_REQUIRED',
            email: profile.email,
            error: 'You already have an account with this email. Enter your password to connect Google.',
          });
        }
        if (!(await bcrypt.compare(password, existing.password))) {
          return res.status(401).json({ code: 'WRONG_PASSWORD', error: 'That password is not correct.' });
        }
        user = await prisma.user.update({
          where: { id: existing.id },
          data: { googleId: profile.googleId },
          select,
        });
      } else {
        if (!role) {
          return res.status(409).json({
            code: 'ROLE_REQUIRED',
            email: profile.email,
            name: profile.name,
            error: 'Choose how you will use HandyMan to finish creating your account.',
          });
        }
        user = await prisma.user.create({ data: { ...profile, role }, select });
        created = true;
      }
    }

    return res.status(created ? 201 : 200).json({ user, token: createToken(user.id), created });
  } catch (error) {
    if (error instanceof GoogleUnavailableError) {
      console.error('Google sign-in unavailable:', error);
      return res.status(503).json({ error: 'Google sign-in is unavailable right now. Please try again.' });
    }
    // Two requests at once for the same new account: the other one created it.
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Your account was just created. Please sign in again.' });
    }
    console.error('Google sign-in error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/password-reset/request', passwordResetLimiter, async (req, res) => {
  if (!isEmailConfigured()) {
    return res.status(503).json({ error: 'Password reset email is not configured on this server.' });
  }

  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.json({ message: passwordResetMessage });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    });

    if (!user) {
      return res.json({ message: passwordResetMessage });
    }

    const recentTokenCount = await prisma.passwordResetToken.count({
      where: {
        userId: user.id,
        createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
    });

    if (recentTokenCount >= 3) {
      return res.json({ message: passwordResetMessage });
    }

    await prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, expiresAt: { lte: new Date() } },
    });

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    try {
      await sendPasswordResetEmail(user, token);
    } catch (error) {
      await prisma.passwordResetToken.deleteMany({ where: { tokenHash } });
      throw error;
    }
    return res.json({ message: passwordResetMessage });
  } catch (error) {
    console.error('Password reset request failed:', error);
    return res.status(503).json({ error: 'Unable to send a password reset email right now.' });
  }
});

router.post('/password-reset/confirm', passwordResetLimiter, async (req, res) => {
  const { token, password } = req.body;

  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'A valid reset link and a password of at least 8 characters are required.' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const now = new Date();

    const reset = await prisma.$transaction(async (transaction) => {
      const resetToken = await transaction.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true, expiresAt: true },
      });

      if (!resetToken || resetToken.expiresAt <= now) {
        return false;
      }

      const consumedToken = await transaction.passwordResetToken.deleteMany({
        where: { id: resetToken.id, expiresAt: { gt: now } },
      });

      if (consumedToken.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: resetToken.userId },
        data: { password: passwordHash },
      });
      await transaction.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId },
      });

      return true;
    });

    if (!reset) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
    }

    return res.json({ message: 'Your password has been reset. You can now log in.' });
  } catch (error) {
    console.error('Password reset confirmation failed:', error);
    return res.status(500).json({ error: 'Unable to reset the password right now.' });
  }
});

// Get current user
router.get('/me', authenticate, async (req, res) => {
  res.json({ user: req.user });
});

// Update user location
router.put('/location', authenticate, async (req, res) => {
  try {
    const { latitude, longitude, address } = req.body;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (
      latitude === null || latitude === undefined || longitude === null || longitude === undefined ||
      !Number.isFinite(lat) || !Number.isFinite(lng) ||
      lat < -90 || lat > 90 || lng < -180 || lng > 180
    ) {
      return res.status(400).json({ error: 'Enter a valid latitude and longitude' });
    }
    if (address !== undefined && address !== null && (typeof address !== 'string' || address.length > 300)) {
      return res.status(400).json({ error: 'Address must be text of up to 300 characters' });
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { latitude: lat, longitude: lng, address: typeof address === 'string' ? address.trim() : undefined },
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


