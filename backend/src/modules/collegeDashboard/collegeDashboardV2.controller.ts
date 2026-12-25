import { Request, Response } from 'express';
import prisma from '../../config/database';
import { AppError } from '../../middleware/error';
import { AIReportService } from './aiReport.service';
import { StudentKPIService } from './studentKPI.service';

const REPORT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const collegeDashboardV2Controller = {
    // 1. GET /api/admin/college/v2/:collegeId/dashboard
    getDashboardKPIs: async (req: Request, res: Response) => {
        const students = await StudentKPIService.getStudents(req.params.collegeId as string);
        const kpis = students.map((s) => s.studentAnalytics);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        res.json({
            success: true,
            data: {
                totalStudents: students.length,
                activeToday: kpis.filter((k) => k.lastActiveAt && k.lastActiveAt >= today).length,
                totalSolved: kpis.reduce((total, k) => total + k.totalSolved, 0),
                averageKPIs: {
                    efficiency: StudentKPIService.averageOf(kpis, 'attemptEfficiency'),
                    difficulty: StudentKPIService.averageOf(kpis, 'difficultyScore'),
                    consistency: StudentKPIService.averageOf(kpis, 'consistencyScore')
                }
            }
        });
    },

    // 2. GET /api/admin/college/v2/:collegeId/students
    getStudentsList: async (req: Request, res: Response) => {
        res.json({ success: true, data: await StudentKPIService.getStudents(req.params.collegeId as string) });
    },

    // 3. GET /api/admin/college/v2/:collegeId/student/:studentId/report
    // Returns the stored AI report, regenerating it when missing or older than 7 days
    getStudentAIReport: async (req: Request, res: Response) => {
        const student = await prisma.collegeStudent.findFirst({
            where: { id: req.params.studentId as string, collegeId: req.params.collegeId as string },
            include: { aiReport: true }
        });
        if (!student) {
            throw new AppError('Student not found', 404);
        }

        const isFresh = student.aiReport && Date.now() - student.aiReport.generatedAt.getTime() < REPORT_MAX_AGE_MS;
        if (isFresh) {
            return res.json({ success: true, data: student.aiReport });
        }

        const [{ studentAnalytics }] = await StudentKPIService.getStudents(student.collegeId, student.id);
        res.json({ success: true, data: await AIReportService.generateStudentReport(student.id, studentAnalytics) });
    },

    // 4. GET /api/admin/college/v2/:collegeId/section-performance
    getSectionPerformance: async (req: Request, res: Response) => {
        const students = await StudentKPIService.getStudents(req.params.collegeId as string);
        const sections = [...new Set(students.map((s) => s.section).filter(Boolean))].sort();

        const data = sections.map((section) => {
            const kpis = students.filter((s) => s.section === section).map((s) => s.studentAnalytics);
            return {
                section,
                studentCount: kpis.length,
                avgEfficiency: StudentKPIService.averageOf(kpis, 'attemptEfficiency'),
                avgSolved: StudentKPIService.averageOf(kpis, 'totalSolved'),
                avgConsistency: StudentKPIService.averageOf(kpis, 'consistencyScore')
            };
        });

        res.json({ success: true, data });
    },

    // 5. GET /api/admin/college/v2/:collegeId/at-risk
    getAtRiskStudents: async (req: Request, res: Response) => {
        const students = await StudentKPIService.getStudents(req.params.collegeId as string);
        const atRisk = students
            .filter(({ studentAnalytics: k }) => k.consistencyScore < 30 || k.attemptEfficiency < 20)
            .slice(0, 50);

        res.json({ success: true, data: atRisk });
    }
};
