import express from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import prisma from '../config/database.js';
import { TERMS_VERSION } from '../config/legal.js';
import { authenticate } from '../middleware/auth.js';
import { deleteAccount } from '../services/accountDeletion.js';
import { announceJobs, deleteOldReports } from '../services/safety.js';

// Everything here is about the signed-in person's own account.
const router = express.Router();
router.use(authenticate);

// Stops someone with a borrowed phone from guessing the password.
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

async function settingsFor(id) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { email: true, password: true, googleId: true, aiSuggestions: true, latitude: true, address: true, createdAt: true },
  });
  return {
    email: user.email,
    hasPassword: Boolean(user.password),
    googleConnected: Boolean(user.googleId),
    aiSuggestions: user.aiSuggestions,
    // The switch is only worth showing when the server can use AI at all.
    aiAvailable: Boolean(process.env.OPENAI_API_KEY),
    hasSavedLocation: user.latitude !== null || Boolean(user.address),
    memberSince: user.createdAt,
  };
}

const handle = (name, action) => async (req, res) => {
  try {
    await action(req, res);
  } catch (error) {
    console.error(`${name} error:`, error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

router.get('/', handle('Account settings', async (req, res) => {
  res.json(await settingsFor(req.user.id));
}));

router.post('/accept-terms', handle('Accept terms', async (req, res) => {
  if (req.body.version !== TERMS_VERSION) {
    return res.status(409).json({ error: 'The terms have changed. Please reload and read the latest version.' });
  }
  await prisma.user.update({
    where: { id: req.user.id },
    data: { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() },
  });
  res.json({ termsVersion: TERMS_VERSION });
}));

router.patch('/', handle('Update settings', async (req, res) => {
  if (typeof req.body.aiSuggestions !== 'boolean') {
    return res.status(400).json({ error: 'Nothing to change' });
  }
  await prisma.user.update({ where: { id: req.user.id }, data: { aiSuggestions: req.body.aiSuggestions } });
  res.json(await settingsFor(req.user.id));
}));

router.delete('/location', handle('Remove saved location', async (req, res) => {
  await prisma.user.update({
    where: { id: req.user.id },
    data: { latitude: null, longitude: null, address: null },
  });
  res.json(await settingsFor(req.user.id));
}));

router.delete('/google', handle('Disconnect Google', async (req, res) => {
  // Without a password there would be no way back in.
  const updated = await prisma.user.updateMany({
    where: { id: req.user.id, password: { not: null } },
    data: { googleId: null },
  });
  if (updated.count === 0) {
    return res.status(409).json({ error: 'Set a password first, so you can still sign in without Google.' });
  }
  res.json(await settingsFor(req.user.id));
}));

// A copy of what HandyMan holds about the person, without other people's details.
router.get('/export', handle('Data export', async (req, res) => {
  const [user, jobs, messages, blocks, reports] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.user.id } }),
    prisma.job.findMany({ where: { OR: [{ customerId: req.user.id }, { handymanId: req.user.id }] }, orderBy: { createdAt: 'asc' } }),
    prisma.message.findMany({
      where: { senderId: req.user.id },
      select: { jobId: true, content: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.block.findMany({ where: { blockerId: req.user.id }, select: { createdAt: true, blocked: { select: { name: true } } } }),
    prisma.report.findMany({ where: { reporterId: req.user.id }, select: { reason: true, details: true, jobId: true, createdAt: true } }),
  ]);
  const { password, googleId, deletedAt, rating, ratingCount, customerScore, customerScoreCount, ...account } = user;

  res.setHeader('Content-Disposition', 'attachment; filename="handyman-my-data.json"');
  res.json({
    exportedAt: new Date(),
    account: { ...account, googleConnected: Boolean(googleId), hasPassword: Boolean(password) },
    activity: jobs.map((job) => {
      const asCustomer = job.customerId === req.user.id;
      return {
        id: job.id,
        yourRole: asCustomer ? 'CUSTOMER' : 'HANDYMAN',
        progress: job.status,
        category: job.category,
        description: job.description,
        // The place belongs to the customer.
        ...(asCustomer ? { address: job.address, latitude: job.latitude, longitude: job.longitude } : {}),
        basePrice: job.basePrice,
        extensionPrice: job.extensionPrice,
        finalPrice: job.finalPrice,
        createdAt: job.createdAt,
        completedAt: job.completedAt,
        ratingYouGave: asCustomer ? job.customerRating : job.handymanRating,
        reviewYouWrote: asCustomer ? job.customerReview : job.handymanReview,
      };
    }),
    messagesYouSent: messages,
    peopleYouBlocked: blocks.map((item) => ({ name: item.blocked.name, createdAt: item.createdAt })),
    reportsYouMade: reports,
  });
}));

router.delete('/', passwordLimiter, handle('Delete account', async (req, res) => {
  const { password, confirm } = req.body;
  if (confirm !== 'DELETE') {
    return res.status(400).json({ error: 'Type DELETE to confirm.' });
  }
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { password: true } });
  if (user.password && !(typeof password === 'string' && await bcrypt.compare(password, user.password))) {
    return res.status(403).json({ code: 'WRONG_PASSWORD', error: 'That password is not correct.' });
  }

  const changed = await deleteAccount(req.user.id);
  try {
    await announceJobs(req, changed);
  } catch (error) {
    // The account is already gone; open screens will catch up when they refresh.
    console.error('Announcing deleted account failed:', error);
  }
  await deleteOldReports();
  res.json({ ok: true });
}));

export default router;
