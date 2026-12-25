import prisma from '../../config/database';
import { getSubmissionsByEmail, solvedProblemIds, submissionsFor } from '../../services/assignment.service';

const POINTS = { EASY: 10, MEDIUM: 20, HARD: 30 };

const percent = (part: number, total: number) => Math.round((part / total) * 100);

const startOfDay = (daysAgo = 0) => {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setHours(0, 0, 0, 0);
    return date;
};

/**
 * Every student of a college with the submissions of the platform account that
 * uses the same email, and the daily assignments given to them.
 */
export async function loadCollegeStudents(collegeId: string, studentId?: string) {
    const students = await prisma.collegeStudent.findMany({
        where: { collegeId, ...(studentId && { id: studentId }) },
        orderBy: { name: 'asc' },
    });
    const emails = students.map((student) => student.email);

    const [submissionsByEmail, programStudents] = await Promise.all([
        getSubmissionsByEmail(emails),
        prisma.programStudent.findMany({
            where: { programId: collegeId, email: { in: emails } },
            select: { email: true, assignments: { select: { problemId: true, date: true } } },
        }),
    ]);
    const assignmentsByEmail = new Map(programStudents.map((student) => [student.email, student.assignments]));

    return students.map((student) => {
        const submissions = submissionsFor(submissionsByEmail, student.email);
        const solved = solvedProblemIds(submissions);
        const assignments = (assignmentsByEmail.get(student.email) || []).map((assignment) => ({
            ...assignment,
            isCompleted: solved.has(assignment.problemId),
        }));
        return { student, submissions, solved, assignments };
    });
}

export type CollegeStudentActivity = Awaited<ReturnType<typeof loadCollegeStudents>>[number];

export async function difficultyByProblem(activity: CollegeStudentActivity[]) {
    const problems = await prisma.problem.findMany({
        where: { id: { in: [...new Set(activity.flatMap((a) => [...a.solved]))] } },
        select: { id: true, difficulty: true },
    });
    return new Map(problems.map((problem) => [problem.id, problem.difficulty]));
}

export const scoreFor = (solved: Set<string>, difficulties: Awaited<ReturnType<typeof difficultyByProblem>>) =>
    [...solved].reduce((total, problemId) => total + (POINTS[difficulties.get(problemId)!] || 0), 0);

export class CollegeDashboardService {
    /**
     * 1. Overview Cards Analytics
     */
    static async getOverview(collegeId: string) {
        const activity = await loadCollegeStudents(collegeId);
        const today = startOfDay();
        const todayByStudent = activity.map((a) => a.submissions.filter((s) => s.createdAt >= today));
        const assignments = activity.flatMap((a) => a.assignments);

        return {
            totalStudents: activity.length,
            activeToday: todayByStudent.filter((submissions) => submissions.length > 0).length,
            solvedToday: todayByStudent.reduce((total, submissions) => total + solvedProblemIds(submissions).size, 0),
            avgSolveRate: assignments.length > 0
                ? percent(assignments.filter((a) => a.isCompleted).length, assignments.length)
                : null,
        };
    }

    /**
     * 2. Performance Analytics
     */
    static async getPerformanceAnalytics(collegeId: string) {
        const activity = await loadCollegeStudents(collegeId);

        const solveRateData = [6, 5, 4, 3, 2, 1, 0].map((daysAgo) => {
            const from = startOfDay(daysAgo);
            const to = startOfDay(daysAgo - 1);
            const inDay = (date: Date) => date >= from && date < to;

            return {
                date: from.toLocaleDateString('en-US', { weekday: 'short' }),
                assigned: activity.reduce((total, a) => total + a.assignments.filter((x) => inDay(x.date)).length, 0),
                solved: activity.reduce(
                    (total, a) => total + solvedProblemIds(a.submissions.filter((s) => inDay(s.createdAt))).size,
                    0
                ),
            };
        });

        const executionTimes = activity
            .flatMap((a) => a.submissions)
            .filter((s) => s.verdict === 'ACCEPTED' && s.executionTime !== null)
            .map((s) => s.executionTime!);
        const solvedCount = activity.reduce((total, a) => total + a.solved.size, 0);
        const attemptsOnSolved = activity.reduce(
            (total, a) => total + a.submissions.filter((s) => a.solved.has(s.problemId)).length,
            0
        );

        return {
            solveRateData,
            avgExecutionTime: executionTimes.length > 0
                ? Math.round(executionTimes.reduce((total, time) => total + time, 0) / executionTimes.length)
                : null,
            avgAttempts: solvedCount > 0 ? Number((attemptsOnSolved / solvedCount).toFixed(1)) : null,
        };
    }

    /**
     * 3. Student Segmentation
     * Uses the share of assigned problems solved, or of attempted problems when
     * the student has no assignments.
     */
    static async getStudentSegmentation(collegeId: string) {
        const activity = await loadCollegeStudents(collegeId);
        const counts = { top: 0, consistent: 0, atRisk: 0, inactive: 0 };

        activity.forEach(({ submissions, solved, assignments }) => {
            if (submissions.length === 0) {
                counts.inactive++;
                return;
            }
            const solveRate = assignments.length > 0
                ? assignments.filter((a) => a.isCompleted).length / assignments.length
                : solved.size / new Set(submissions.map((s) => s.problemId)).size;

            if (solveRate >= 0.9) counts.top++;
            else if (solveRate >= 0.5) counts.consistent++;
            else counts.atRisk++;
        });

        return {
            segments: [
                { name: 'Top Performers', value: counts.top, color: '#10B981' },
                { name: 'Consistent Solvers', value: counts.consistent, color: '#3B82F6' },
                { name: 'At Risk', value: counts.atRisk, color: '#F59E0B' },
                { name: 'Inactive', value: counts.inactive, color: '#EF4444' }
            ]
        };
    }

    /**
     * 4. Integrity Analytics
     * The platform records none of these signals, so there is nothing to score.
     */
    static getIntegrityAnalytics() {
        return {
            tracked: false,
            signals: ['Pasted code', 'Tab switches'],
        };
    }

    /**
     * 5. Problem Analytics
     * Attempts and solves both count students, not submissions.
     */
    static async getProblemAnalytics(collegeId: string) {
        const activity = await loadCollegeStudents(collegeId);
        const byProblem = new Map<string, { attempts: number; solves: number }>();

        activity.forEach(({ submissions, solved }) => {
            new Set(submissions.map((s) => s.problemId)).forEach((problemId) => {
                const stats = byProblem.get(problemId) || { attempts: 0, solves: 0 };
                stats.attempts++;
                if (solved.has(problemId)) stats.solves++;
                byProblem.set(problemId, stats);
            });
        });

        const titles = await prisma.problem.findMany({
            where: { id: { in: [...byProblem.keys()] } },
            select: { id: true, title: true },
        });
        const problems = titles.map(({ id, title }) => {
            const stats = byProblem.get(id)!;
            return { problemId: id, title, ...stats, solveRate: percent(stats.solves, stats.attempts) };
        });

        return {
            mostSolved: problems.filter((p) => p.solves > 0).sort((a, b) => b.solves - a.solves).slice(0, 5),
            leastSolved: problems.filter((p) => p.solveRate < 100).sort((a, b) => a.solveRate - b.solveRate).slice(0, 5),
        };
    }

    /**
     * 6. College Leaderboard
     */
    static async getLeaderboard(collegeId: string) {
        const activity = await loadCollegeStudents(collegeId);
        const difficulties = await difficultyByProblem(activity);

        return activity
            .map(({ student, solved }) => ({
                studentId: student.id,
                name: student.name,
                email: student.email,
                problemsSolved: solved.size,
                score: scoreFor(solved, difficulties),
            }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 50);
    }
}
