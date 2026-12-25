// backend/src/routes/submission.routes.ts
import { Router } from 'express';
import {
  submitCode,
  getSubmission,
  getUserSubmissions,
  getSubmissionStatus,
  getLeaderboard,
  getProgress,
} from '@/controllers/submission.controller';
import { authenticate } from '@/middleware/auth';
import { asyncHandler } from '@/middleware/asyncHandler';
import { publicLimiter } from '@/middleware/rateLimiter';

const router = Router();

router.post('/', authenticate, asyncHandler(submitCode));

// Reads use the relaxed publicLimiter, NOT the strict submissionLimiter,
// which prevents 429 errors during result polling
router.get('/my', publicLimiter, authenticate, asyncHandler(getUserSubmissions));
router.get('/progress', publicLimiter, authenticate, asyncHandler(getProgress));
router.get('/leaderboard', publicLimiter, asyncHandler(getLeaderboard));
router.get('/:id', publicLimiter, authenticate, asyncHandler(getSubmission));
router.get('/:id/status', publicLimiter, authenticate, asyncHandler(getSubmissionStatus));

export default router;
