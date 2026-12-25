-- AlterTable: empty means the problem is still hidden. Existing problems have been public since they were added.
ALTER TABLE "Problem" ADD COLUMN "publicAt" TIMESTAMP(3);
UPDATE "Problem" SET "publicAt" = "createdAt";
ALTER TABLE "Problem" ALTER COLUMN "publicAt" SET DEFAULT CURRENT_TIMESTAMP;

-- Weekly contests use public problems, so they no longer change ratings
UPDATE "Contest"
SET "description" = REPLACE("description", 'Solve problems, climb the leaderboard, and earn rating points.', 'Solve problems and climb the leaderboard.')
WHERE "status" IN ('UPCOMING', 'ACTIVE') AND "contestType" = 'WEEKLY_START';
