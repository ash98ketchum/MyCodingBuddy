import { Request, Response } from 'express';
import { CollegeDashboardService } from './collegeDashboard.service';

const respondWith = (load: (collegeId: string) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.json({ success: true, data: await load(req.params.collegeId as string) });
};

export const collegeDashboardController = {
    getOverview: respondWith((collegeId) => CollegeDashboardService.getOverview(collegeId)),
    getPerformanceAnalytics: respondWith((collegeId) => CollegeDashboardService.getPerformanceAnalytics(collegeId)),
    getStudentSegmentation: respondWith((collegeId) => CollegeDashboardService.getStudentSegmentation(collegeId)),
    getIntegrityAnalytics: respondWith(async () => CollegeDashboardService.getIntegrityAnalytics()),
    getProblemAnalytics: respondWith((collegeId) => CollegeDashboardService.getProblemAnalytics(collegeId)),
    getLeaderboard: respondWith((collegeId) => CollegeDashboardService.getLeaderboard(collegeId)),
};
