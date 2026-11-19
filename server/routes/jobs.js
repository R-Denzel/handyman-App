import express from 'express';
import { z } from 'zod';
import prisma from '../config/database.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import { findNearbyHandymen } from '../services/locationService.js';
import { categorizeIssue } from '../services/aiService.js';
import { eligible, participant } from '../services/jobPolicy.js';
import { servicePrices } from '../services/pricing.js';

const router = express.Router();
router.use(authenticate);
const person = { id: true, name: true, phone: true, avatar: true };
const include = { customer: { select: person }, handyman: { select: person } };
const statuses = ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED'];
const handle = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (error) { console.error('Job operation failed:', error); res.status(500).json({ error: 'Unable to process job. Please try again.' }); }
};
const notify = (req, job) => {
  req.app.get('io').to(`job:${job.id}`).emit('job-status-changed', job);
  req.app.get('io').emit('jobs-changed');
};
const getJob = id => prisma.job.findUnique({ where: { id }, include });
const publicRequest = job => ({ ...job, latitude: Math.round(job.latitude * 100) / 100, longitude: Math.round(job.longitude * 100) / 100, address: 'Exact location shared after acceptance', customer: { id: job.customer.id, name: job.customer.name }, customerId: undefined });
router.get('/pricing', (req, res) => res.json({ currency: 'UGX', paymentMethod: 'Pay the handyman directly by cash or mobile money', prices: servicePrices() }));

router.post('/', authorize('CUSTOMER'), validate(z.object({ description: z.string().trim().min(5).max(5000), category: z.enum(['PLUMBING', 'ELECTRICAL', 'CARPENTRY', 'PAINTING', 'APPLIANCE_REPAIR', 'HVAC', 'GENERAL']).optional(), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), address: z.string().trim().max(500).default('') })), handle(async (req, res) => {
  const category = req.body.category || await categorizeIssue(req.body.description);
  const basePrice = servicePrices()[category];
  if (!basePrice) return res.status(503).json({ error: 'Bookings for this category are unavailable until service prices are configured' });
  const job = await prisma.job.create({ data: { ...req.body, category, basePrice, customerId: req.user.id }, include });
  notify(req, job); res.status(201).json(job);
}));
router.get('/', handle(async (req, res) => {
  if (req.query.status && !statuses.includes(req.query.status)) return res.status(400).json({ error: 'Invalid job status' });
  const jobs = await prisma.job.findMany({ where: { OR: [{ customerId: req.user.id }, { handymanId: req.user.id }, ...(req.user.role === 'HANDYMAN' ? [{ status: 'PENDING', handymanId: null, category: { in: req.user.serviceCategories } }] : [])], ...(req.query.status ? { status: req.query.status } : {}) }, include, orderBy: { createdAt: 'desc' } });
  res.json(jobs.filter(job => participant(job, req.user.id) || eligible(job, req.user)).map(job => participant(job, req.user.id) ? job : publicRequest(job)));
}));
router.get('/:jobId/handymen', handle(async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (!participant(job, req.user.id)) return res.status(403).json({ error: 'Access denied' });
  res.json(await findNearbyHandymen(prisma, job.latitude, job.longitude, job.category, 10));
}));
router.get('/:jobId', handle(async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (participant(job, req.user.id)) return res.json(job);
  if (eligible(job, req.user)) return res.json(publicRequest(job));
  res.status(403).json({ error: 'Access denied' });
}));
router.post('/:jobId/accept', authorize('HANDYMAN'), handle(async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (!eligible(job, req.user)) return res.status(409).json({ error: 'Job unavailable or outside your service area/categories' });
  const result = await prisma.job.updateMany({ where: { id: job.id, status: 'PENDING', handymanId: null }, data: { handymanId: req.user.id, status: 'ACCEPTED', acceptedAt: new Date() } });
  if (!result.count) return res.status(409).json({ error: 'Another handyman already accepted this job' });
  const updated = await getJob(job.id); notify(req, updated); res.json(updated);
}));
router.post('/:jobId/start', authorize('HANDYMAN'), handle(async (req, res) => {
  const result = await prisma.job.updateMany({ where: { id: req.params.jobId, handymanId: req.user.id, status: 'ACCEPTED' }, data: { status: 'IN_PROGRESS', startedAt: new Date() } });
  if (!result.count) return res.status(409).json({ error: 'Only your accepted job can be started' });
  const job = await getJob(req.params.jobId); notify(req, job); res.json(job);
}));
router.post('/:jobId/reject', authorize('HANDYMAN'), handle(async (req, res) => {
  const result = await prisma.job.updateMany({ where: { id: req.params.jobId, handymanId: req.user.id, status: 'ACCEPTED' }, data: { status: 'PENDING', handymanId: null, acceptedAt: null, extensionPrice: null, finalPrice: null } });
  if (!result.count) return res.status(409).json({ error: 'Only accepted jobs can be released before work starts' });
  const job = await getJob(req.params.jobId); notify(req, job);
  req.app.get('io').in(`user:${req.user.id}`).socketsLeave(`job:${job.id}`);
  res.json(job);
}));
router.post('/:jobId/cancel', authorize('CUSTOMER'), handle(async (req, res) => {
  const result = await prisma.job.updateMany({ where: { id: req.params.jobId, customerId: req.user.id, status: { in: ['PENDING', 'ACCEPTED'] } }, data: { status: 'CANCELLED' } });
  if (!result.count) return res.status(409).json({ error: 'Only pending or accepted jobs can be cancelled' });
  const job = await getJob(req.params.jobId); notify(req, job); res.json(job);
}));
router.post('/:jobId/request-extension', authorize('HANDYMAN'), validate(z.object({ extensionPrice: z.number().int().positive().max(100000000) })), handle(async (req, res) => {
  const result = await prisma.job.updateMany({ where: { id: req.params.jobId, handymanId: req.user.id, status: 'IN_PROGRESS', extensionPrice: null, finalPrice: null }, data: { extensionPrice: req.body.extensionPrice } });
  if (!result.count) return res.status(409).json({ error: 'Extensions require work in progress and no existing extension' });
  const job = await getJob(req.params.jobId); notify(req, job); res.json(job);
}));
for (const decision of ['approve', 'decline']) router.post(`/:jobId/${decision}-extension`, authorize('CUSTOMER'), handle(async (req, res) => {
  const job = await getJob(req.params.jobId);
  if (!job || job.customerId !== req.user.id) return res.status(403).json({ error: 'Access denied' });
  if (job.status !== 'IN_PROGRESS' || job.extensionPrice === null || job.finalPrice !== null) return res.status(409).json({ error: 'No pending extension' });
  const result = await prisma.job.updateMany({ where: { id: job.id, status: 'IN_PROGRESS', extensionPrice: job.extensionPrice, finalPrice: null }, data: decision === 'approve' ? { finalPrice: job.basePrice + job.extensionPrice } : { extensionPrice: null } });
  if (!result.count) return res.status(409).json({ error: 'Job changed. Please refresh.' });
  const updated = await getJob(job.id); notify(req, updated); res.json(updated);
}));
router.post('/:jobId/complete', authorize('HANDYMAN'), handle(async (req, res) => {
  const result = await prisma.$transaction(async tx => {
    const job = await tx.job.findUnique({ where: { id: req.params.jobId } });
    if (!job || job.handymanId !== req.user.id || job.status !== 'IN_PROGRESS' || (job.extensionPrice !== null && job.finalPrice === null)) return false;
    const claim = await tx.job.updateMany({ where: { id: job.id, status: 'IN_PROGRESS', extensionPrice: job.extensionPrice, finalPrice: job.finalPrice }, data: { status: 'COMPLETED', completedAt: new Date(), finalPrice: job.finalPrice ?? job.basePrice } });
    if (!claim.count) return false;
    await tx.user.update({ where: { id: req.user.id }, data: { totalJobs: { increment: 1 } } });
    return true;
  });
  if (!result) return res.status(409).json({ error: 'Job must be in progress with price requests resolved before completion' });
  const job = await getJob(req.params.jobId); notify(req, job); res.json(job);
}));
export default router;
