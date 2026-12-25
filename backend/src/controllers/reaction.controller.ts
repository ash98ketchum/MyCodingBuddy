// backend/src/controllers/reaction.controller.ts
import { Response } from 'express';
import { AuthRequest } from '@/middleware/auth';
import prisma from '@/config/database';
import { lockTarget } from '@/controllers/vote.controller';

// Toggle reaction (add or remove)
export const toggleReaction = async (req: AuthRequest, res: Response) => {
    const { emoji, discussionId, commentId } = req.body;
    const userId = req.user!.userId;

    const target = discussionId ? { discussionId } : { commentId };

    const reaction = await prisma.$transaction(async (tx) => {
        await lockTarget(tx, target);

        const { count } = await tx.reaction.deleteMany({ where: { userId, emoji, ...target } });
        if (count > 0) return null;

        return tx.reaction.create({
            data: { userId, emoji, ...target },
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                    },
                },
            },
        });
    });

    if (!reaction) {
        res.json({
            success: true,
            message: 'Reaction removed',
            action: 'removed',
        });
        return;
    }

    res.status(201).json({
        success: true,
        data: reaction,
        action: 'added',
    });
};

// Get reactions for discussion or comment
export const getReactions = async (req: AuthRequest, res: Response) => {
    const { discussionId, commentId } = req.query;

    const reactions = await prisma.reaction.findMany({
        where: discussionId
            ? { discussionId: discussionId as string }
            : { commentId: commentId as string },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                },
            },
        },
        orderBy: {
            createdAt: 'asc',
        },
    });

    // Group by emoji
    const grouped = reactions.reduce((acc: any, reaction) => {
        if (!acc[reaction.emoji]) {
            acc[reaction.emoji] = {
                emoji: reaction.emoji,
                count: 0,
                users: [],
            };
        }
        acc[reaction.emoji].count++;
        acc[reaction.emoji].users.push({
            id: reaction.user.id,
            username: reaction.user.username,
        });
        return acc;
    }, {});

    res.json({
        success: true,
        data: Object.values(grouped),
    });
};
