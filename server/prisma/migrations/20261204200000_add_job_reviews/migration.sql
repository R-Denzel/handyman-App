-- AlterTable
ALTER TABLE "jobs" ADD COLUMN "customerRating" INTEGER,
ADD COLUMN "customerReview" TEXT,
ADD COLUMN "ratedAt" TIMESTAMP(3);
