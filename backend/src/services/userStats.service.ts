import prisma from '@/config/database';
import { publicProblem } from './problemVisibility.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Submissions per UTC day over the last year, as { '2026-01-31': 4 }. */
export const getActivity = async (userId: string): Promise<Record<string, number>> => {
    const since = new Date(Date.now() - 371 * DAY_MS); // the calendar shows 53 full weeks
    const rows = await prisma.$queryRaw<{ day: string; count: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
        FROM "Submission"
        WHERE "userId" = ${userId} AND NOT "isSampleRun" AND "createdAt" >= ${since}
        GROUP BY 1`;
    return Object.fromEntries(rows.map((row) => [row.day, row.count]));
};

/** The problems a user has solved, latest first solve on top. An administrator may have tried hidden ones. */
export const getSolvedProblems = (userId: string) =>
    prisma.$queryRaw<{ title: string; slug: string; difficulty: string; solvedAt: Date }[]>`
        SELECT p.title, p.slug, p.difficulty::text AS difficulty, MIN(s."createdAt") AS "solvedAt"
        FROM "Submission" s JOIN "Problem" p ON p.id = s."problemId"
        WHERE s."userId" = ${userId} AND s.verdict = 'ACCEPTED' AND NOT s."isSampleRun" AND p."publicAt" IS NOT NULL
        GROUP BY p.id ORDER BY "solvedAt" DESC`;

/** How many different problems a user has solved, by difficulty. */
export const getSolvedStats = async (userId: string) => {
    const rows = await prisma.problem.groupBy({
        by: ['difficulty'],
        where: { ...publicProblem(), submissions: { some: { userId, verdict: 'ACCEPTED', isSampleRun: false } } },
        _count: true,
    });
    const count = (difficulty: string) => rows.find((row) => row.difficulty === difficulty)?._count ?? 0;

    return {
        easy: count('EASY'),
        medium: count('MEDIUM'),
        hard: count('HARD'),
        total: rows.reduce((sum, row) => sum + row._count, 0),
    };
};
