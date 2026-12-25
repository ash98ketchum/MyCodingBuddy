// backend/src/routes/problem.routes.ts
import { Router } from 'express';
import {
  getProblems,
  getProblem,
  getEditorial,
  setBookmark,
  removeBookmark,
  createProblem,
  updateProblem,
  deleteProblem,
  getProblemStats,
  getGlobalStats,
} from '@/controllers/problem.controller';
import { authenticate, optionalAuth, requireAdmin } from '@/middleware/auth';
import { asyncHandler } from '@/middleware/asyncHandler';

const router = Router();

router.get('/global-stats', asyncHandler(getGlobalStats));
router.get('/', optionalAuth, asyncHandler(getProblems));
router.get('/stats', asyncHandler(getProblemStats));
router.get('/:slug', optionalAuth, asyncHandler(getProblem));
router.get('/:slug/editorial', authenticate, asyncHandler(getEditorial));
router.put('/:id/bookmark', authenticate, asyncHandler(setBookmark));
router.delete('/:id/bookmark', authenticate, asyncHandler(removeBookmark));
router.post('/', authenticate, requireAdmin, asyncHandler(createProblem));
router.put('/:id', authenticate, requireAdmin, asyncHandler(updateProblem));
router.delete('/:id', authenticate, requireAdmin, asyncHandler(deleteProblem));

export default router;
