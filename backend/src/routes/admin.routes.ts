// backend/src/routes/admin.routes.ts
import { Router } from 'express';
import {
  getDashboardStats,
  getAllUsers,
  updateUser,
  deleteUser,
  getAllSubmissions,
  createAdminUser,
  getSystemHealth,
  getAllSubscriptions,
  updateSubscription,
} from '@/controllers/admin.controller';
import { authenticate, requireAdmin } from '@/middleware/auth';
import { asyncHandler } from '@/middleware/asyncHandler';

const router = Router();

// All admin routes require authentication and admin role
router.use(authenticate);
router.use(requireAdmin);

router.get('/dashboard', asyncHandler(getDashboardStats));
router.get('/users', asyncHandler(getAllUsers));
router.put('/users/:id', asyncHandler(updateUser));
router.delete('/users/:id', asyncHandler(deleteUser));
router.get('/submissions', asyncHandler(getAllSubmissions));
router.post('/create-admin', asyncHandler(createAdminUser));
router.get('/health', asyncHandler(getSystemHealth));
router.get('/subscriptions', asyncHandler(getAllSubscriptions));
router.put('/subscriptions/:id', asyncHandler(updateSubscription));

export default router;
