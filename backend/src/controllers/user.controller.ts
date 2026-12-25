// backend/src/controllers/user.controller.ts
import { Request, Response } from 'express';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';
import { getActivity, getSolvedProblems, getSolvedStats } from '@/services/userStats.service';

const MAX_CONTESTS = 50;
const MAX_RATINGS = 200;

/** What everyone may see about a user. Name and email stay private; bio, country and organization are up to them. */
export const getPublicProfile = async (req: Request, res: Response) => {
    const user = await prisma.user.findUnique({
        where: { username: req.params.username as string },
        select: {
            id: true, username: true, avatar: true, role: true, rating: true, createdAt: true,
            showDetails: true, bio: true, country: true, organization: true,
        },
    });
    if (!user) throw new AppError('User not found', 404);

    const { role, showDetails, bio, country, organization, ...profile } = user;
    const [solvedStats, solvedProblems, activity, ratings, contests, higherRated] = await Promise.all([
        getSolvedStats(user.id),
        getSolvedProblems(user.id),
        getActivity(user.id),
        prisma.ratingRecord.findMany({
            where: { userId: user.id },
            select: { rating: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: MAX_RATINGS,
        }),
        prisma.contestParticipant.findMany({
            where: { userId: user.id, isBanned: false, rank: { not: null }, contest: { isPublic: true, status: 'ENDED' } },
            select: {
                rank: true,
                score: true,
                ratingChange: true,
                contest: { select: { title: true, slug: true, endTime: true, ratingChange: true } },
            },
            orderBy: { contest: { endTime: 'desc' } },
            take: MAX_CONTESTS,
        }),
        user.rating === null ? 0 : prisma.user.count({ where: { role: 'USER', rating: { gt: user.rating } } }),
    ]);

    res.json({
        success: true,
        data: {
            ...profile,
            // The leaderboard leaves out administrators and people without a rating
            rank: role === 'USER' && user.rating !== null ? higherRated + 1 : null,
            details: showDetails ? { bio, country, organization } : null,
            solvedStats,
            solvedProblems,
            activity,
            ratings: ratings.reverse(),
            contests: contests.map(({ contest, ratingChange, ...result }) => ({
                ...result,
                title: contest.title,
                slug: contest.slug,
                endTime: contest.endTime,
                ratingChange: contest.ratingChange ? ratingChange : null,
            })),
        },
    });
};
