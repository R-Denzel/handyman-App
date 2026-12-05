-- AlterTable
ALTER TABLE "users" ADD COLUMN "ratingCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "customerScore" DOUBLE PRECISION,
ADD COLUMN "customerScoreCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN "handymanRating" INTEGER,
ADD COLUMN "handymanReview" TEXT,
ADD COLUMN "handymanRatedAt" TIMESTAMP(3);

-- Backfill counts for existing reviews
UPDATE "users" u SET "ratingCount" = (
  SELECT COUNT(*) FROM "jobs" j WHERE j."handymanId" = u."id" AND j."customerRating" IS NOT NULL
);
