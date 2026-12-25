import { Prisma } from '@prisma/client';
import prisma from '../config/database';

type Db = Prisma.TransactionClient;

/** Hidden problems open the moment a public contest that uses them starts. */
export const publicProblem = (): Prisma.ProblemWhereInput => ({
    OR: [
        { publicAt: { not: null } },
        {
            contests: {
                some: { contest: { isPublic: true, status: { not: 'CANCELLED' }, startTime: { lte: new Date() } } },
            },
        },
    ],
});

export const visibleProblem = (user?: { role: string }): Prisma.ProblemWhereInput =>
    user?.role === 'ADMIN' ? {} : publicProblem();

/**
 * Records when hidden problems became public. Runs every minute, and before a contest is
 * edited or deleted, because a problem people have seen must not become hidden again.
 */
export async function releaseProblems(db: Db = prisma) {
    await db.$executeRaw`
        UPDATE "Problem" AS p SET "publicAt" = opened."startTime"
        FROM (
            SELECT cp."problemId", MIN(c."startTime") AS "startTime"
            FROM "ContestProblem" cp JOIN "Contest" c ON c.id = cp."contestId"
            WHERE c."isPublic" AND c.status <> 'CANCELLED' AND c."startTime" <= ${new Date()}
            GROUP BY cp."problemId"
        ) AS opened
        WHERE p.id = opened."problemId" AND p."publicAt" IS NULL`;
}

/** The contests with a problem that people can read, or could have read, before the start. */
export async function findContestsWithKnownProblems(contestIds: string[], db: Db = prisma): Promise<Set<string>> {
    if (contestIds.length === 0) return new Set();
    const rows = await db.$queryRaw<{ id: string }[]>`
        SELECT DISTINCT c.id
        FROM "Contest" c
        JOIN "ContestProblem" cp ON cp."contestId" = c.id
        JOIN "Problem" p ON p.id = cp."problemId"
        WHERE c.id = ANY(${contestIds}::text[]) AND (
            p."publicAt" < c."startTime"
            OR EXISTS (
                SELECT 1 FROM "ContestProblem" other JOIN "Contest" earlier ON earlier.id = other."contestId"
                WHERE other."problemId" = p.id AND earlier."isPublic" AND earlier.status <> 'CANCELLED'
                    AND earlier."startTime" < c."startTime"
            )
        )`;
    return new Set(rows.map((row) => row.id));
}
