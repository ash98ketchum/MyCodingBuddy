// backend/src/routes/contest.routes.ts
import { Router } from 'express';
import * as contestController from '../controllers/contest.controller';
import { authenticate, optionalAuth, requireAdmin, requireVerifiedEmail } from '../middleware/auth';

const router = Router();
const adminOnly = [authenticate, requireAdmin];

// Public routes (optionalAuth to detect logged-in user)
router.get('/', optionalAuth, contestController.listContests);
router.get('/:slug', optionalAuth, contestController.getContest);
router.get('/:id/leaderboard', optionalAuth, contestController.getLeaderboard);
router.get('/:id/announcements', optionalAuth, contestController.getAnnouncements);

// Authenticated user routes
router.post('/:id/register', authenticate, requireVerifiedEmail, contestController.registerForContest);
router.delete('/:id/register', authenticate, contestController.unregisterFromContest);
router.get('/:id/my-status', authenticate, contestController.getMyStatus);

// Admin routes — CRUD
router.post('/', adminOnly, contestController.createContest);
router.put('/:id', adminOnly, contestController.updateContest);
router.delete('/:id', adminOnly, contestController.deleteContest);

// Admin routes — Announcements
router.post('/:id/announcements', adminOnly, contestController.sendAnnouncement);

// Admin routes — Participants management
router.get('/:id/participants', adminOnly, contestController.getContestParticipants);
router.post('/:id/participants/:userId/ban', adminOnly, contestController.banParticipant);
router.delete('/:id/participants/:userId/ban', adminOnly, contestController.unbanParticipant);
router.get('/:id/participants/:userId/solutions', adminOnly, contestController.getParticipantSolutions);

export default router;
