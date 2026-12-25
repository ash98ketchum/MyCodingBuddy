import express from 'express';
import { adminProgramController } from '../controllers/admin-program.controller';
import { authenticate, requireAdmin } from '../middleware/auth';
import { asyncHandler } from '../middleware/asyncHandler';

const router = express.Router();

// All program routes are protected and strictly admin-only
router.use(authenticate);
router.use(requireAdmin);

// Bloom Filter API
router.get('/bloom', asyncHandler(adminProgramController.getBloomFilter));

// List Programs API
router.get('/list', asyncHandler(adminProgramController.getPrograms));

// Create Program API
router.post('/create', asyncHandler(adminProgramController.createProgram));

// Get Program Details API
router.get('/details/:id', asyncHandler(adminProgramController.getProgramDetails));

// Student Verification API
router.get('/students/verify', asyncHandler(adminProgramController.verifyStudent));

// Problems Listing API
router.get('/problems', asyncHandler(adminProgramController.getProblems));

// Assignment API
router.post('/assign', asyncHandler(adminProgramController.assignProblem));

export default router;
