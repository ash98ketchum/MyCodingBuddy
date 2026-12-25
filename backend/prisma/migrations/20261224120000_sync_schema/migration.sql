-- Every statement is idempotent so this also applies to databases that were
-- brought up to date with `prisma db push`.

-- Enums
DO $$ BEGIN
  CREATE TYPE "ContestType" AS ENUM ('WEEKLY_START', 'WEEKLY_END', 'CUSTOM');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ContestStatus" AS ENUM ('UPCOMING', 'ACTIVE', 'ENDED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Columns
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "googleId" TEXT,
  ADD COLUMN IF NOT EXISTS "githubId" TEXT;

ALTER TABLE "Submission"
  ADD COLUMN IF NOT EXISTS "isSampleRun" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Contest"
  ADD COLUMN IF NOT EXISTS "contestType" "ContestType" NOT NULL DEFAULT 'CUSTOM',
  ADD COLUMN IF NOT EXISTS "status" "ContestStatus" NOT NULL DEFAULT 'UPCOMING',
  ADD COLUMN IF NOT EXISTS "bannerImage" TEXT;

ALTER TABLE "ContestParticipant"
  ADD COLUMN IF NOT EXISTS "isBanned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "bannedReason" TEXT,
  ADD COLUMN IF NOT EXISTS "startedAt" TIMESTAMP(3);

ALTER TABLE "Discussion"
  ADD COLUMN IF NOT EXISTS "tags" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "viewCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "isClosed" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Comment"
  ADD COLUMN IF NOT EXISTS "parentId" TEXT,
  ADD COLUMN IF NOT EXISTS "isAccepted" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Vote"
  ADD COLUMN IF NOT EXISTS "commentId" TEXT;

ALTER TABLE "College"
  ADD COLUMN IF NOT EXISTS "subscriptionPlan" "PlanType" NOT NULL DEFAULT 'FREE',
  ADD COLUMN IF NOT EXISTS "subscriptionEnd" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL;
ALTER TABLE "Discussion" ALTER COLUMN "problemId" DROP NOT NULL;
ALTER TABLE "Vote" ALTER COLUMN "discussionId" DROP NOT NULL;

-- Tables
CREATE TABLE IF NOT EXISTS "ContestAnnouncement" (
    "id" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContestAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Reaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "discussionId" TEXT,
    "commentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Reaction_pkey" PRIMARY KEY ("id")
);

-- Reaction tables created by `db push` have "type" instead of "emoji"
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Reaction' AND column_name = 'type'
  ) THEN
    ALTER TABLE "Reaction" RENAME COLUMN "type" TO "emoji";
    ALTER TABLE "Reaction" ALTER COLUMN "emoji" DROP DEFAULT;
    UPDATE "Reaction" SET "emoji" = '👍' WHERE "emoji" = 'LIKE';
  END IF;
END $$;

DROP INDEX IF EXISTS "Reaction_userId_discussionId_key";
DROP INDEX IF EXISTS "Reaction_userId_commentId_key";

CREATE TABLE IF NOT EXISTS "Program" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");
CREATE UNIQUE INDEX IF NOT EXISTS "User_githubId_key" ON "User"("githubId");
CREATE INDEX IF NOT EXISTS "Contest_status_idx" ON "Contest"("status");
CREATE INDEX IF NOT EXISTS "Contest_contestType_idx" ON "Contest"("contestType");
CREATE INDEX IF NOT EXISTS "ContestAnnouncement_contestId_idx" ON "ContestAnnouncement"("contestId");
CREATE INDEX IF NOT EXISTS "Comment_parentId_idx" ON "Comment"("parentId");
CREATE INDEX IF NOT EXISTS "Reaction_discussionId_idx" ON "Reaction"("discussionId");
CREATE INDEX IF NOT EXISTS "Reaction_commentId_idx" ON "Reaction"("commentId");
CREATE UNIQUE INDEX IF NOT EXISTS "Reaction_userId_discussionId_emoji_key" ON "Reaction"("userId", "discussionId", "emoji");
CREATE UNIQUE INDEX IF NOT EXISTS "Reaction_userId_commentId_emoji_key" ON "Reaction"("userId", "commentId", "emoji");
CREATE INDEX IF NOT EXISTS "Vote_commentId_idx" ON "Vote"("commentId");
CREATE UNIQUE INDEX IF NOT EXISTS "Vote_userId_commentId_key" ON "Vote"("userId", "commentId");

-- Foreign keys
DO $$ BEGIN
  ALTER TABLE "ContestAnnouncement" ADD CONSTRAINT "ContestAnnouncement_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "Contest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Reaction" ADD CONSTRAINT "Reaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Reaction" ADD CONSTRAINT "Reaction_discussionId_fkey" FOREIGN KEY ("discussionId") REFERENCES "Discussion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Reaction" ADD CONSTRAINT "Reaction_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Vote" ADD CONSTRAINT "Vote_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- `db push` never creates this view
CREATE MATERIALIZED VIEW IF NOT EXISTS college_student_summary AS
SELECT
  cs."id" AS student_id,
  cs."collegeId" AS college_id,
  COUNT(csa."id") FILTER (WHERE csa."isAccepted" = true) AS total_solved,
  COUNT(csa."id") AS total_attempts,
  AVG(csa."executionTime") AS avg_execution_time,
  MAX(csa."createdAt") AS last_active_at
FROM "CollegeStudent" cs
LEFT JOIN "CollegeSubmissionAnalytics" csa ON csa."studentId" = cs."id"
GROUP BY cs."id", cs."collegeId";

CREATE UNIQUE INDEX IF NOT EXISTS "college_student_summary_student_id_idx" ON college_student_summary (student_id);
