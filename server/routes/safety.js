import express from 'express';
import { rateLimit } from 'express-rate-limit';
import prisma from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { sendReportEmail } from '../services/emailService.js';
import { announceJobs, deleteOldReports, releaseJobs } from '../services/safety.js';

const router = express.Router();
router.use(authenticate);

const REASONS = ['HARASSMENT', 'INAPPROPRIATE', 'SCAM', 'SAFETY', 'FAKE_PROFILE', 'OTHER'];

const reportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'You have sent many reports. Please try again later.' },
});

// Customers and handymen only ever meet the other role.
async function loadOtherPerson(req, res) {
  const { userId } = req.body;
  const person = typeof userId === 'string' && userId !== req.user.id
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, deletedAt: true } })
    : null;
  if (!person || person.deletedAt || person.role === req.user.role) {
    res.status(404).json({ error: 'Person not found' });
    return null;
  }
  return person;
}

async function block(req, otherId) {
  const pair = req.user.role === 'CUSTOMER'
    ? { customerId: req.user.id, handymanId: otherId }
    : { customerId: otherId, handymanId: req.user.id };
  const changed = await prisma.$transaction(async (tx) => {
    await tx.block.upsert({
      where: { blockerId_blockedId: { blockerId: req.user.id, blockedId: otherId } },
      update: {},
      create: { blockerId: req.user.id, blockedId: otherId },
    });
    return releaseJobs(tx, pair);
  });
  await announceJobs(req, changed);
}

// People I have blocked
router.get('/blocks', async (req, res) => {
  try {
    const blocks = await prisma.block.findMany({
      where: { blockerId: req.user.id, blocked: { deletedAt: null } },
      select: { createdAt: true, blocked: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(blocks.map((item) => ({ ...item.blocked, blockedAt: item.createdAt })));
  } catch (error) {
    console.error('List blocks error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/blocks', async (req, res) => {
  try {
    const person = await loadOtherPerson(req, res);
    if (!person) return;
    await block(req, person.id);
    res.status(201).json({ id: person.id, name: person.name });
  } catch (error) {
    console.error('Block error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/blocks/:userId', async (req, res) => {
  try {
    await prisma.block.deleteMany({ where: { blockerId: req.user.id, blockedId: req.params.userId } });
    res.json({ ok: true });
  } catch (error) {
    console.error('Unblock error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Report a person, optionally about one job, and optionally block them too.
router.post('/reports', reportLimiter, async (req, res) => {
  try {
    const { jobId, reason } = req.body;
    const details = typeof req.body.details === 'string' ? req.body.details.trim() : '';
    if (!REASONS.includes(reason)) return res.status(400).json({ error: 'Choose a reason' });
    if (details.length > 1000) return res.status(400).json({ error: 'Details must be 1,000 characters or fewer' });

    const person = await loadOtherPerson(req, res);
    if (!person) return;

    // Attach the latest chat only when the job really is between these two people.
    const job = typeof jobId === 'string'
      ? await prisma.job.findFirst({
          where: {
            id: jobId,
            OR: [
              { customerId: req.user.id, handymanId: person.id },
              { customerId: person.id, handymanId: req.user.id },
              // An open request can be reported by a handyman who has not taken it.
              { customerId: person.id, handymanId: null, status: 'PENDING' },
            ],
          },
          select: { id: true, handymanId: true },
        })
      : null;
    const messages = job?.handymanId
      ? await prisma.message.findMany({
          where: { jobId: job.id },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: { senderId: true, content: true, createdAt: true },
        })
      : [];

    const report = await prisma.report.create({
      data: {
        reporterId: req.user.id,
        reportedUserId: person.id,
        jobId: job?.id ?? null,
        reason,
        details: details || null,
        messages: messages.length > 0 ? messages.reverse().map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })) : undefined,
      },
    });

    if (req.body.block === true) await block(req, person.id);
    // The report is saved either way; the email only makes it quicker to notice.
    try {
      await sendReportEmail(report);
    } catch (error) {
      console.error('Report email failed:', error);
    }
    await deleteOldReports();
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Report error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
