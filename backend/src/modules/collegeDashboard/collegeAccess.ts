import { Response, NextFunction } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { asyncHandler } from '../../middleware/asyncHandler';

/**
 * Colleges created from program groups have upper-case IDs (COLLEGE_2026), while
 * others keep their generated ID, so prefer an exact match before upper-casing.
 */
export const resolveCollegeId = async (rawId: string): Promise<string> => {
    const id = rawId.trim();
    const exact = await prisma.college.findUnique({ where: { id }, select: { id: true } });
    return exact ? exact.id : id.toUpperCase();
};

/**
 * Only the college named in the path counts here. A collegeId in the query or
 * body is ignored, so one college's admin cannot reach another college's data.
 */
export const requireCollegeAccess = asyncHandler(async (req: AuthRequest, _res: Response, next: NextFunction) => {
    const collegeId = await resolveCollegeId(req.params.collegeId as string);

    if (req.user?.role !== 'ADMIN') {
        const membership = await prisma.collegeAdmin.findFirst({
            where: { userId: req.user!.userId, collegeId },
            select: { id: true },
        });
        if (!membership) {
            throw new AppError('You are not an admin for this college', 403);
        }
    }

    req.params.collegeId = collegeId;
    next();
});
