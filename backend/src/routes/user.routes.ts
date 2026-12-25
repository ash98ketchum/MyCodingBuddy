import { Router } from 'express';
import { getPublicProfile } from '@/controllers/user.controller';
import { asyncHandler } from '@/middleware/asyncHandler';

const router = Router();

router.get('/:username', asyncHandler(getPublicProfile));

export default router;
