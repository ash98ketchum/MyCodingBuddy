import { z } from 'zod';
import prisma from '../../config/database';
import { GroqService } from '../../services/groq.service';
import { StudentKPIs } from './studentKPI.service';

const reportSchema = z.object({
    summary: z.string().min(1).max(2000),
    strengths: z.array(z.string().max(300)).max(5),
    weaknesses: z.array(z.string().max(300)).max(5),
    improvementPlan: z.string().min(1).max(2000),
    recommendedDiff: z.enum(['EASY', 'MEDIUM', 'HARD'])
});

const INSTRUCTIONS = `Act as a Senior Placement Coordinator and Technical Evaluator.
Write an objective performance review of a student from their coding practice statistics. Refer to them as "the student".
Use these keys:
- summary (string): one brief paragraph on placement readiness
- strengths (array of up to 3 strings)
- weaknesses (array of up to 2 strings)
- improvementPlan (string): one specific, actionable paragraph
- recommendedDiff (string): EASY, MEDIUM or HARD`;

export class AIReportService {
    static async generateStudentReport(studentId: string, kpis: StudentKPIs) {
        const generated = await GroqService.completeJson(
            INSTRUCTIONS,
            {
                problemsSolved: kpis.totalSolved,
                totalAttempts: kpis.totalAttempts,
                acceptedSubmissionsPercent: Math.round(kpis.attemptEfficiency),
                averageExecutionTimeMs: kpis.avgExecutionTime,
                difficultyPoints: kpis.difficultyScore,
                activeDaysLast30Percent: Math.round(kpis.consistencyScore)
            },
            reportSchema
        );
        const report = { ...generated, integrityContext: 'Not tracked' };

        return prisma.aIStudentReport.upsert({
            where: { studentId },
            create: { studentId, ...report } as any,
            update: { ...report, generatedAt: new Date() }
        });
    }
}
