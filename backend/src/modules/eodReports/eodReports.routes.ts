import { Router } from 'express';
import { eodReportsController } from './eodReports.controller';
import { authenticate, requireAdmin } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/asyncHandler';

const router = Router();

// Secure admin routes
router.use(authenticate, requireAdmin);

router.post('/generate', asyncHandler(eodReportsController.triggerManualReport));
router.get('/download', asyncHandler(eodReportsController.downloadReport));
router.get('/status', asyncHandler(eodReportsController.getReportStatus));

export default router;
