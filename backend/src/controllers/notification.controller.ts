// backend/src/controllers/notification.controller.ts
import { Response } from 'express';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '@/middleware/auth';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';
import { REMINDER_LEAD_MS } from '@/services/contestReminder.service';

const MAX_ITEMS = 20;
const PREVIEW_LENGTH = 120;

/** Comments other people left on this user's discussions, or as replies to their comments. */
const commentsFor = (userId: string): Prisma.CommentWhereInput => ({
    userId: { not: userId },
    OR: [{ discussion: { userId } }, { parent: { userId } }],
});

const REMINDER_DAYS = 7;

/** One reminder per contest the user signed up for, from an hour before it starts. */
const contestReminders = async (userId: string, now: Date) => {
    const rows = await prisma.contestParticipant.findMany({
        where: {
            userId,
            isBanned: false,
            contest: {
                status: { not: 'CANCELLED' },
                startTime: {
                    lte: new Date(now.getTime() + REMINDER_LEAD_MS),
                    gte: new Date(now.getTime() - REMINDER_DAYS * 24 * 60 * 60 * 1000),
                },
            },
        },
        select: { registeredAt: true, contest: { select: { id: true, title: true, slug: true, startTime: true } } },
    });
    return rows
        .map(({ registeredAt, contest: { id, ...contest } }) => ({
            id: `contest-${id}`,
            createdAt: new Date(contest.startTime.getTime() - REMINDER_LEAD_MS),
            registeredAt,
            contest,
        }))
        // Whoever signs up in the last hour knows that it is about to start
        .filter((reminder) => reminder.registeredAt < reminder.createdAt)
        .map(({ registeredAt, ...reminder }) => reminder);
};

const getSeenAt = async (userId: string) => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { notificationsSeenAt: true } });
    if (!user) throw new AppError('User not found', 404);
    return user.notificationsSeenAt;
};

export const getUnreadCount = async (req: AuthRequest, res: Response) => {
    const userId = req.user!.userId;
    const seenAt = await getSeenAt(userId);
    const [comments, reminders] = await Promise.all([
        prisma.comment.count({ where: { ...commentsFor(userId), createdAt: { gt: seenAt } } }),
        contestReminders(userId, new Date()),
    ]);

    res.json({ success: true, data: { unread: comments + reminders.filter((r) => r.createdAt > seenAt).length } });
};

/** Returns the latest notifications and marks everything up to now as read. */
export const readNotifications = async (req: AuthRequest, res: Response) => {
    const userId = req.user!.userId;
    const now = new Date();
    const seenAt = await getSeenAt(userId);

    const [comments, reminders] = await Promise.all([prisma.comment.findMany({
        where: { ...commentsFor(userId), createdAt: { lte: now } },
        select: {
            id: true,
            content: true,
            createdAt: true,
            user: { select: { username: true } },
            parent: { select: { userId: true } },
            discussion: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: MAX_ITEMS,
    }), contestReminders(userId, now)]);
    await prisma.user.update({ where: { id: userId }, data: { notificationsSeenAt: now } });

    res.json({
        success: true,
        data: [
            ...reminders,
            ...comments.map(({ parent, content, ...comment }) => ({
                ...comment,
                preview: content.slice(0, PREVIEW_LENGTH),
                isReply: parent?.userId === userId,
            })),
        ]
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, MAX_ITEMS)
            .map((item) => ({ ...item, unread: item.createdAt > seenAt })),
    });
};
