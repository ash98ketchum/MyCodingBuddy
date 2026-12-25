// backend/src/controllers/discussion.controller.ts
import { Response } from 'express';
import { Prisma } from '@prisma/client';
import { AuthRequest } from '@/middleware/auth';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';
import { findLiveContest, getLiveProblemIds } from '@/services/contest.service';
import { publicProblem } from '@/services/problemVisibility.service';
import { isNewView } from '@/utils/views';
import { normalizeTags } from '@/utils/tags';

// Talking about a problem would give answers away while a contest is using it
export const assertDiscussionOpen = async (problemId: string | null | undefined, user?: { role: string }) => {
    if (problemId && user?.role !== 'ADMIN' && (await findLiveContest(problemId))) {
        throw new AppError('This problem is part of a live contest. Its discussions open again when the contest ends.', 403);
    }
};

// Get all discussions with pagination and filters
export const getDiscussions = async (req: AuthRequest, res: Response) => {
    const { page = '1', limit = '20', problemId, tags, sort = 'recent' } = req.query;

    // Validate sort parameter
    const VALID_SORT_VALUES = ['recent', 'popular', 'unanswered'] as const;
    if (sort && !VALID_SORT_VALUES.includes(sort as any)) {
        return res.status(400).json({
            success: false,
            message: `Invalid sort parameter. Must be one of: ${VALID_SORT_VALUES.join(', ')}`,
            errorCode: 'INVALID_SORT_PARAM'
        });
    }

    // Validate and parse pagination
    const pageNum = parseInt(page as string, 10);
    const limitNum = parseInt(limit as string, 10);

    if (isNaN(pageNum) || pageNum < 1) {
        return res.status(400).json({
            success: false,
            message: 'Invalid page number. Must be a positive integer.',
            errorCode: 'INVALID_PAGE'
        });
    }

    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
        return res.status(400).json({
            success: false,
            message: 'Invalid limit. Must be between 1 and 100.',
            errorCode: 'INVALID_LIMIT'
        });
    }

    const skip = (pageNum - 1) * limitNum;

    const where: any = {};

    if (problemId && typeof problemId === 'string') {
        where.problemId = problemId;
    }

    const liveProblemIds = await getLiveProblemIds();
    if (liveProblemIds.length > 0) {
        where.OR = [{ problemId: null }, { problemId: { notIn: liveProblemIds } }];
    }

    if (tags && typeof tags === 'string') {
        // Simple tag search (contains)
        where.tags = {
            contains: tags,
            mode: 'insensitive',
        };
    }

    // Safe orderBy construction with switch
    let orderBy: Prisma.DiscussionOrderByWithRelationInput;
    switch (sort) {
        case 'popular':
            orderBy = { viewCount: 'desc' };
            break;
        case 'unanswered':
            orderBy = { createdAt: 'desc' };
            where.comments = { none: {} };
            break;
        case 'recent':
        default:
            orderBy = { createdAt: 'desc' };
            break;
    }

    const [discussions, total] = await Promise.all([
        prisma.discussion.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        username: true,
                        avatar: true,
                        rating: true,
                    },
                },
                problem: {
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        difficulty: true,
                    },
                },
                comments: {
                    where: { isAccepted: true },
                    select: { id: true, isAccepted: true },
                    take: 1,
                },
                _count: {
                    select: {
                        comments: true,
                    },
                },
            },
            orderBy: [{ isPinned: 'desc' }, orderBy, { id: 'desc' }],
            skip,
            take: limitNum,
        }),
        prisma.discussion.count({ where }),
    ]);

    res.json({
        success: true,
        data: {
            discussions,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
            },
        },
    });
};

const reactionUser = {
    user: {
        select: {
            id: true,
            username: true,
        },
    },
};

const toUserVote = (votes: { value: number }[]) =>
    votes.length === 0 ? null : votes[0].value > 0 ? 'UP' : 'DOWN';

// Nests replies of any depth under their parent
const buildCommentTree = <T extends { id: string; parentId: string | null; votes: { value: number }[] }>(comments: T[]) => {
    const nodes = comments.map(({ votes, ...comment }) => ({
        ...comment,
        userVote: toUserVote(votes),
        replies: [] as unknown[],
    }));
    const byId = new Map(nodes.map((node) => [node.id, node]));

    nodes.forEach((node) => {
        if (node.parentId) byId.get(node.parentId)?.replies.push(node);
    });
    return nodes.filter((node) => !node.parentId);
};

// Get single discussion by ID
export const getDiscussionById = async (req: AuthRequest, res: Response) => {
    const { id } = req.params;

    if (!id || typeof id !== 'string') {
        throw new AppError('Discussion ID is required', 400);
    }

    // Matches no votes for visitors who aren't signed in
    const userId = req.user?.userId ?? '';

    const discussion = await prisma.discussion.findUnique({
        where: { id },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                    rating: true,
                },
            },
            problem: {
                select: {
                    id: true,
                    title: true,
                    slug: true,
                    difficulty: true,
                },
            },
            reactions: { include: reactionUser },
            votes: { where: { userId } },
            comments: {
                include: {
                    user: {
                        select: {
                            id: true,
                            username: true,
                            avatar: true,
                            rating: true,
                        },
                    },
                    reactions: { include: reactionUser },
                    votes: { where: { userId } },
                },
                orderBy: [
                    { isAccepted: 'desc' },
                    { upvotes: 'desc' },
                    { createdAt: 'asc' },
                ],
            },
            _count: {
                select: {
                    comments: true,
                },
            },
        },
    });

    if (!discussion) {
        throw new AppError('Discussion not found', 404);
    }

    await assertDiscussionOpen(discussion.problemId, req.user);

    // Reloading the page or opening your own post is not another view
    if (discussion.userId !== userId && isNewView(`${userId || req.ip}:${id}`)) {
        // Raw SQL leaves updatedAt alone
        await prisma.$executeRaw`UPDATE "Discussion" SET "viewCount" = "viewCount" + 1 WHERE "id" = ${id}`;
        discussion.viewCount++;
    }

    const { votes, comments, ...rest } = discussion;

    res.json({
        success: true,
        data: {
            discussion: {
                ...rest,
                userVote: toUserVote(votes),
                comments: buildCommentTree(comments),
            },
        },
    });
};

// Create new discussion
export const createDiscussion = async (req: AuthRequest, res: Response) => {
    const { title, content, problemId, tags } = req.body;
    const userId = req.user!.userId;

    if (problemId && !(await prisma.problem.count({ where: { id: problemId, ...publicProblem() } }))) {
        throw new AppError('Problem not found', 404);
    }
    await assertDiscussionOpen(problemId, req.user);

    const discussion = await prisma.discussion.create({
        data: {
            title: title.trim(),
            content: content.trim(),
            userId,
            problemId: problemId || null,
            tags: normalizeTags(tags),
        },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                    rating: true,
                },
            },
            problem: {
                select: {
                    id: true,
                    title: true,
                    slug: true,
                },
            },
        },
    });

    res.status(201).json({
        success: true,
        data: discussion,
    });
};

// Update discussion
export const updateDiscussion = async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const { title, content, tags } = req.body;
    const userId = req.user!.userId;

    if (!id || typeof id !== 'string') {
        throw new AppError('Discussion ID is required', 400);
    }

    const discussion = await prisma.discussion.findUnique({
        where: { id },
    });

    if (!discussion) {
        throw new AppError('Discussion not found', 404);
    }

    if (discussion.userId !== userId) {
        throw new AppError('You can only update your own discussions', 403);
    }

    const updated = await prisma.discussion.update({
        where: { id },
        data: {
            title: title?.trim(),
            content: content?.trim(),
            tags: tags === undefined ? undefined : normalizeTags(tags),
        },
        include: {
            user: {
                select: {
                    id: true,
                    username: true,
                    avatar: true,
                },
            },
        },
    });

    res.json({
        success: true,
        data: updated,
    });
};

// Delete discussion
export const deleteDiscussion = async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const userRole = req.user!.role;

    if (!id || typeof id !== 'string') {
        throw new AppError('Discussion ID is required', 400);
    }

    const discussion = await prisma.discussion.findUnique({
        where: { id },
    });

    if (!discussion) {
        throw new AppError('Discussion not found', 404);
    }

    // Only owner or admin can delete
    if (discussion.userId !== userId && userRole !== 'ADMIN') {
        throw new AppError('You can only delete your own discussions', 403);
    }

    await prisma.discussion.delete({
        where: { id },
    });

    res.json({
        success: true,
        message: 'Discussion deleted successfully',
    });
};

// Toggle pin (admin only)
export const togglePin = async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const userRole = req.user!.role;

    if (!id || typeof id !== 'string') {
        throw new AppError('Discussion ID is required', 400);
    }

    if (userRole !== 'ADMIN') {
        throw new AppError('Only admins can pin discussions', 403);
    }

    const discussion = await prisma.discussion.findUnique({
        where: { id },
    });

    if (!discussion) {
        throw new AppError('Discussion not found', 404);
    }

    const updated = await prisma.discussion.update({
        where: { id },
        data: {
            isPinned: !discussion.isPinned,
        },
    });

    res.json({
        success: true,
        data: updated,
    });
};

// Toggle close
export const toggleClose = async (req: AuthRequest, res: Response) => {
    const { id } = req.params;
    const userId = req.user!.userId;
    const userRole = req.user!.role;

    if (!id || typeof id !== 'string') {
        throw new AppError('Discussion ID is required', 400);
    }

    const discussion = await prisma.discussion.findUnique({
        where: { id },
    });

    if (!discussion) {
        throw new AppError('Discussion not found', 404);
    }

    // Only owner or admin can close
    if (discussion.userId !== userId && userRole !== 'ADMIN') {
        throw new AppError('You can only close your own discussions', 403);
    }

    const updated = await prisma.discussion.update({
        where: { id },
        data: {
            isClosed: !discussion.isClosed,
        },
    });

    res.json({
        success: true,
        data: updated,
    });
};
