import prisma from '../config/database.js';
import { publishJobUpdate, removeFromJobRoom } from './realtime.js';

// Reports are deleted after this long, as the privacy policy says.
export const REPORT_RETENTION_DAYS = 365;

/** Ids of everyone this person blocked, or was blocked by. */
export async function blockedUserIds(userId) {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return new Set(blocks.map((block) => (block.blockerId === userId ? block.blockedId : block.blockerId)));
}

/** True when either person has blocked the other. */
export async function isBlockedPair(userId, otherId) {
  if (!userId || !otherId) return false;
  const count = await prisma.block.count({
    where: { OR: [{ blockerId: userId, blockedId: otherId }, { blockerId: otherId, blockedId: userId }] },
  });
  return count > 0;
}

/**
 * Take the handyman off jobs that have not started, so the customer can find
 * someone else. The old chat and trip go too: the next handyman must not see them.
 */
export async function releaseJobs(tx, where) {
  const jobs = await tx.job.findMany({
    where: { ...where, handymanId: where.handymanId ?? { not: null }, status: { in: ['PENDING', 'ACCEPTED'] } },
    select: { id: true, handymanId: true },
  });
  const ids = jobs.map((job) => job.id);
  if (ids.length > 0) {
    await tx.message.deleteMany({ where: { jobId: { in: ids } } });
    await tx.locationUpdate.deleteMany({ where: { jobId: { in: ids } } });
    await tx.job.updateMany({
      where: { id: { in: ids } },
      data: {
        status: 'PENDING', handymanId: null, acceptedAt: null,
        tripSharingStartedAt: null, tripSharingExpiresAt: null,
      },
    });
  }
  return jobs;
}

/** Tell open screens about jobs changed by a block or a deleted account. */
export async function announceJobs(req, changed) {
  for (const { id, handymanId } of changed) {
    removeFromJobRoom(req, id, handymanId);
    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true, avatar: true } },
        handyman: { select: { id: true, name: true, phone: true, avatar: true } },
      },
    });
    if (job) publishJobUpdate(req, job);
  }
}

export async function deleteOldReports() {
  const before = new Date(Date.now() - REPORT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  try {
    await prisma.report.deleteMany({ where: { createdAt: { lt: before } } });
  } catch (error) {
    console.error('Old report cleanup failed:', error);
  }
}
