import { Router } from 'express';
import { collegeDashboardController } from './collegeDashboard.controller';
import { collegeDashboardV2Controller } from './collegeDashboardV2.controller';
import { collegeInvitationController } from './collegeInvitation.controller';
import { requireCollegeAccess } from './collegeAccess';
import { authenticate } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/asyncHandler';

const router = Router();
const collegeAdminOnly = [authenticate, requireCollegeAccess];

// --- Public Routes ---
router.post('/invitation/opt-out', asyncHandler(collegeInvitationController.optOut));

// --- Phase 2: AI & Fast KPI Routes ---
router.get('/v2/:collegeId/dashboard', collegeAdminOnly, asyncHandler(collegeDashboardV2Controller.getDashboardKPIs));
router.get('/v2/:collegeId/students', collegeAdminOnly, asyncHandler(collegeDashboardV2Controller.getStudentsList));
router.get('/v2/:collegeId/student/:studentId/report', collegeAdminOnly, asyncHandler(collegeDashboardV2Controller.getStudentAIReport));
router.get('/v2/:collegeId/section-performance', collegeAdminOnly, asyncHandler(collegeDashboardV2Controller.getSectionPerformance));
router.get('/v2/:collegeId/at-risk', collegeAdminOnly, asyncHandler(collegeDashboardV2Controller.getAtRiskStudents));

router.get('/:collegeId/overview', collegeAdminOnly, asyncHandler(collegeDashboardController.getOverview));
router.get('/:collegeId/performance', collegeAdminOnly, asyncHandler(collegeDashboardController.getPerformanceAnalytics));
router.get('/:collegeId/student-segmentation', collegeAdminOnly, asyncHandler(collegeDashboardController.getStudentSegmentation));
router.get('/:collegeId/integrity', collegeAdminOnly, asyncHandler(collegeDashboardController.getIntegrityAnalytics));
router.get('/:collegeId/problems', collegeAdminOnly, asyncHandler(collegeDashboardController.getProblemAnalytics));
router.get('/:collegeId/leaderboard', collegeAdminOnly, asyncHandler(collegeDashboardController.getLeaderboard));

// --- Phase 2: Invitations ---
router.post('/:collegeId/invite-students', collegeAdminOnly, asyncHandler(collegeInvitationController.inviteStudents));
router.get('/:collegeId/invitations', collegeAdminOnly, asyncHandler(collegeInvitationController.getInvitations));

export default router;
