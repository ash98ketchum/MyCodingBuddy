// backend/src/controllers/vote.controller.ts
import { Response } from 'express';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '@/middleware/auth';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';

interface VoteTarget {
    discussionId?: string;
    commentId?: string;
}

// Locks the discussion or comment row so that simultaneous requests run one after another.
// Returns its author.
export const lockTarget = async (tx: Prisma.TransactionClient, { discussionId, commentId }: VoteTarget) => {
    const rows = discussionId
        ? await tx.$queryRaw<{ userId: string }[]>`SELECT "userId" FROM "Discussion" WHERE "id" = ${discussionId} FOR UPDATE`
        : await tx.$queryRaw<{ userId: string }[]>`SELECT "userId" FROM "Comment" WHERE "id" = ${commentId} FOR UPDATE`;

    if (rows.length === 0) {
        throw new AppError(discussionId ? 'Discussion not found' : 'Comment not found', 404);
    }
    return rows[0].userId;
};

// Replaces the user's vote (0 removes it) and recounts the totals.
// Raw SQL leaves "updatedAt" alone, so voting doesn't mark a comment as edited.
const setVote = (userId: string, { discussionId, commentId }: VoteTarget, value: 1 | -1 | 0) =>
    prisma.$transaction(async (tx) => {
        const target = discussionId ? { discussionId } : { commentId };
        const authorId = await lockTarget(tx, target);
        if (value !== 0 && authorId === userId) {
            throw new AppError("You can't vote on your own post", 400);
        }

        await tx.vote.deleteMany({ where: { userId, ...target } });
        if (value !== 0) {
            await tx.vote.create({ data: { userId, value, ...target } });
        }

        const [upvotes, downvotes] = await Promise.all([
            tx.vote.count({ where: { ...target, value: 1 } }),
            tx.vote.count({ where: { ...target, value: -1 } }),
        ]);
        if (discussionId) {
            await tx.$executeRaw`UPDATE "Discussion" SET "upvotes" = ${upvotes}, "downvotes" = ${downvotes} WHERE "id" = ${discussionId}`;
        } else {
            await tx.$executeRaw`UPDATE "Comment" SET "upvotes" = ${upvotes}, "downvotes" = ${downvotes} WHERE "id" = ${commentId}`;
        }

        return { upvotes, downvotes };
    });

// Vote on discussion or comment. Sending the same vote twice has no further effect.
export const vote = async (req: AuthRequest, res: Response) => {
    const { type, discussionId, commentId } = req.body;
    const counts = await setVote(req.user!.userId, { discussionId, commentId }, type === 'UP' ? 1 : -1);

    res.json({
        success: true,
        message: 'Vote recorded',
        data: { ...counts, userVote: type },
    });
};

// Remove vote
export const removeVote = async (req: AuthRequest, res: Response) => {
    const { discussionId, commentId } = req.body;
    const counts = await setVote(req.user!.userId, { discussionId, commentId }, 0);

    res.json({
        success: true,
        message: 'Vote removed',
        data: { ...counts, userVote: null },
    });
};
