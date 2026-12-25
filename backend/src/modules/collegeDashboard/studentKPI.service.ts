import { CollegeStudentActivity, difficultyByProblem, loadCollegeStudents, scoreFor } from './collegeDashboard.service';

const CONSISTENCY_WINDOW_DAYS = 30;

const average = (values: number[]) =>
    values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : 0;

export interface StudentKPIs {
    totalSolved: number;
    totalAttempts: number;
    attemptEfficiency: number;
    difficultyScore: number;
    consistencyScore: number;
    avgExecutionTime: number | null;
    lastActiveAt: Date | null;
}

export class StudentKPIService {
    private static computeKPIs({ submissions, solved }: CollegeStudentActivity, difficultyScore: number): StudentKPIs {
        const accepted = submissions.filter((s) => s.verdict === 'ACCEPTED');
        const executionTimes = accepted.filter((s) => s.executionTime !== null).map((s) => s.executionTime!);

        const windowStart = new Date();
        windowStart.setDate(windowStart.getDate() - CONSISTENCY_WINDOW_DAYS);
        const activeDays = new Set(
            submissions.filter((s) => s.createdAt >= windowStart).map((s) => s.createdAt.toISOString().split('T')[0])
        ).size;

        return {
            totalSolved: solved.size,
            totalAttempts: submissions.length,
            attemptEfficiency: submissions.length > 0 ? (accepted.length / submissions.length) * 100 : 0,
            difficultyScore,
            consistencyScore: Math.min(100, (activeDays / CONSISTENCY_WINDOW_DAYS) * 100),
            avgExecutionTime: executionTimes.length > 0 ? Math.round(average(executionTimes)) : null,
            lastActiveAt: submissions[0]?.createdAt ?? null,
        };
    }

    /** Students of a college with their KPIs, best solvers first. */
    static async getStudents(collegeId: string, studentId?: string) {
        const activity = await loadCollegeStudents(collegeId, studentId);
        const difficulties = await difficultyByProblem(activity);

        return activity
            .map((a) => ({ ...a.student, studentAnalytics: this.computeKPIs(a, scoreFor(a.solved, difficulties)) }))
            .sort((a, b) => b.studentAnalytics.totalSolved - a.studentAnalytics.totalSolved);
    }

    static averageOf(kpis: StudentKPIs[], key: 'attemptEfficiency' | 'difficultyScore' | 'consistencyScore' | 'totalSolved') {
        return average(kpis.map((k) => k[key]));
    }
}
