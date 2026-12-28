import prisma from '../config/database.js';
import { releaseJobs } from './safety.js';

/**
 * Permanently delete someone's personal data. Jobs that another person took part
 * in stay in that person's history, without names, text or places. The account row
 * stays as an empty "Deleted user" so those jobs still open. The email address and
 * Google account can be used to sign up again.
 */
export async function deleteAccount(userId) {
  return prisma.$transaction(async (tx) => {
    // As a handyman: jobs not started go back to the customer.
    const released = await releaseJobs(tx, { handymanId: userId });

    // As a customer: requests nobody took are removed completely.
    await tx.job.deleteMany({ where: { customerId: userId, handymanId: null } });

    const mine = { OR: [{ customerId: userId }, { handymanId: userId }] };
    const jobs = await tx.job.findMany({ where: mine, select: { id: true, handymanId: true } });
    const jobIds = jobs.map((job) => job.id);
    await tx.message.deleteMany({ where: { OR: [{ jobId: { in: jobIds } }, { senderId: userId }] } });
    await tx.locationUpdate.deleteMany({ where: { jobId: { in: jobIds } } });
    // Work under way cannot carry on without one side.
    await tx.job.updateMany({
      where: { ...mine, status: { in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] } },
      data: { status: 'CANCELLED', tripSharingExpiresAt: null, tripSharingStartedAt: null },
    });
    // Written reviews by or about them go; the star numbers stay in averages.
    await tx.job.updateMany({ where: mine, data: { customerReview: null, handymanReview: null } });
    await tx.job.updateMany({
      where: { customerId: userId },
      data: { description: 'Removed because the customer deleted their account.', address: '', latitude: 0, longitude: 0 },
    });

    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
    await tx.report.updateMany({ where: { reporterId: userId }, data: { reporterId: null } });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted-${userId}@deleted.invalid`,
        name: 'Deleted user',
        password: null, googleId: null, phone: null, avatar: null, bio: null,
        serviceCategories: [], isAvailable: false,
        latitude: null, longitude: null, address: null,
        rating: 0, ratingCount: 0, customerScore: null, customerScoreCount: 0, totalJobs: 0,
        termsVersion: null, termsAcceptedAt: null, aiSuggestions: false,
        deletedAt: new Date(),
      },
    });
    return [...released, ...jobs];
  }, { timeout: 20000 });
}
