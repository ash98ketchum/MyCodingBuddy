-- Existing accounts start with nothing unread
ALTER TABLE "User" ADD COLUMN "notificationsSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
