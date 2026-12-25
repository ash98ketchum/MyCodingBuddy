// backend/src/workers/userProgress.ts
import { Prisma } from '@prisma/client';

const DEFAULT_RATING = 1200;
const K_FACTOR = 32;
const DAY_MS = 24 * 60 * 60 * 1000;

const utcDay = (date: Date) => Math.floor(date.getTime() / DAY_MS);

export const ratingAfterSolve = (rating: number | null, problemRating: number): number => {
    const current = rating ?? DEFAULT_RATING;
    const expectedScore = 1 / (1 + Math.pow(10, (problemRating - current) / 400));
    return current + Math.round(K_FACTOR * (1 - expectedScore));
};

/** Consecutive UTC days with at least one accepted submission. */
export const streakAfterSolve = (
    streak: number | null,
    lastSolvedAt: Date | null,
    solvedAt: Date
): number => {
    const current = streak ?? 0;
    if (!lastSolvedAt) return 1;
    const daysSince = utcDay(solvedAt) - utcDay(lastSolvedAt);
    if (daysSince <= 0) return Math.max(current, 1);
    return daysSince === 1 ? current + 1 : 1;
};

/** The saved streak is only updated by a solve, so it has to be checked against today's date. */
export const currentStreak = (streak: number | null, lastSolvedAt: Date | null, now = new Date()): number =>
    lastSolvedAt && utcDay(now) - utcDay(lastSolvedAt) <= 1 ? streak ?? 0 : 0;

/**
 * Updates the solver's rating and streak. The caller must be in the transaction that
 * saves the verdict and must hold the lock taken by lockUser.
 */
export const recordSolve = async (
    tx: Prisma.TransactionClient,
    submission: { id: string; userId: string; problemId: string; createdAt: Date },
    problemRating: number
) => {
    const { userId, problemId } = submission;
    const [user, previousAccept, solutionView] = await Promise.all([
        tx.user.findUniqueOrThrow({
            where: { id: submission.userId },
            select: { rating: true, streak: true, lastSolvedAt: true },
        }),
        tx.submission.findFirst({
            where: {
                userId: submission.userId,
                problemId: submission.problemId,
                verdict: 'ACCEPTED',
                isSampleRun: false,
                id: { not: submission.id },
            },
            select: { id: true },
        }),
        tx.solutionView.findUnique({ where: { userId_problemId: { userId, problemId } } }),
    ]);

    const solvedAt = submission.createdAt;
    const rating = ratingAfterSolve(user.rating, problemRating);
    // Only a first solve counts, and only if the solution had not been opened before
    const isRated = !previousAccept && !(solutionView && solutionView.createdAt <= solvedAt);
    if (isRated && rating !== user.rating) {
        await tx.ratingRecord.create({ data: { userId: submission.userId, rating } });
    }
    await tx.user.update({
        where: { id: submission.userId },
        data: {
            ...(isRated && { rating }),
            streak: streakAfterSolve(user.streak, user.lastSolvedAt, solvedAt),
            lastSolvedAt: user.lastSolvedAt && user.lastSolvedAt > solvedAt ? user.lastSolvedAt : solvedAt,
        },
    });
};

/** Serialises a user's verdicts so two accepts of one problem cannot both be the first. */
export const lockUser = (tx: Prisma.TransactionClient, userId: string) =>
    tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
