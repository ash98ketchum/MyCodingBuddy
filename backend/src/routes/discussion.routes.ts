// backend/src/routes/discussion.routes.ts
import { Router } from 'express';
import {
    getDiscussions,
    getDiscussionById,
    createDiscussion,
    updateDiscussion,
    deleteDiscussion,
    togglePin,
    toggleClose,
} from '@/controllers/discussion.controller';
import {
    createComment,
    updateComment,
    deleteComment,
    markAsAccepted,
} from '@/controllers/comment.controller';
import {
    toggleReaction,
    getReactions,
} from '@/controllers/reaction.controller';
import {
    vote,
    removeVote,
} from '@/controllers/vote.controller';
import { getUnreadCount, readNotifications } from '@/controllers/notification.controller';
import { authenticate, optionalAuth, requireVerifiedEmail } from '@/middleware/auth';
import { asyncHandler } from '@/middleware/asyncHandler';
import { validate } from '@/middleware/validate';
import { z } from 'zod';

const router = Router();

const discussionBody = z.object({
    title: z.string().trim().min(1, 'Is required').max(200, 'Must be 200 characters or fewer'),
    content: z.string().trim().min(1, 'Is required').max(20000, 'Must be 20,000 characters or fewer'),
    problemId: z.string().max(100).nullish(),
    tags: z.string().max(200).nullish(),
});
const createDiscussionSchema = z.object({ body: discussionBody });
const updateDiscussionSchema = z.object({
    body: discussionBody.pick({ title: true, content: true }).partial().extend({
        tags: z.string().max(200).optional(),
    }),
});

const commentContent = z.string().trim().min(1, 'Is required').max(5000, 'Must be 5,000 characters or fewer');
const createCommentSchema = z.object({
    body: z.object({ content: commentContent, parentId: z.string().max(100).nullish() }),
});
const updateCommentSchema = z.object({ body: z.object({ content: commentContent }) });

const target = {
    discussionId: z.string().min(1).max(100).nullish(),
    commentId: z.string().min(1).max(100).nullish(),
};
const hasOneTarget = (value: { discussionId?: string | null; commentId?: string | null }) =>
    Boolean(value.discussionId) !== Boolean(value.commentId);
const targetMessage = { message: 'Provide either discussionId or commentId' };

const voteSchema = z.object({
    body: z.object({ ...target, type: z.enum(['UP', 'DOWN']) }).refine(hasOneTarget, targetMessage),
});
const removeVoteSchema = z.object({ body: z.object(target).refine(hasOneTarget, targetMessage) });
const reactionSchema = z.object({
    body: z.object({
        ...target,
        emoji: z.string().max(16).regex(/^(?=.*\p{Extended_Pictographic})[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u, 'Must be an emoji'),
    }).refine(hasOneTarget, targetMessage),
});
const getReactionsSchema = z.object({ query: z.object(target).refine(hasOneTarget, targetMessage) });

// Discussion routes
router.get('/discussions', asyncHandler(getDiscussions));
router.get('/discussions/:id', optionalAuth, asyncHandler(getDiscussionById));
router.post('/discussions', authenticate, requireVerifiedEmail, validate(createDiscussionSchema), asyncHandler(createDiscussion));
router.put('/discussions/:id', authenticate, validate(updateDiscussionSchema), asyncHandler(updateDiscussion));
router.delete('/discussions/:id', authenticate, asyncHandler(deleteDiscussion));
router.post('/discussions/:id/pin', authenticate, asyncHandler(togglePin));
router.post('/discussions/:id/close', authenticate, asyncHandler(toggleClose));

// Comment routes
router.post('/discussions/:discussionId/comments', authenticate, requireVerifiedEmail, validate(createCommentSchema), asyncHandler(createComment));
router.put('/comments/:id', authenticate, validate(updateCommentSchema), asyncHandler(updateComment));
router.delete('/comments/:id', authenticate, asyncHandler(deleteComment));
router.post('/comments/:id/accept', authenticate, asyncHandler(markAsAccepted));

// Notification routes
router.get('/notifications/unread', authenticate, asyncHandler(getUnreadCount));
router.post('/notifications/read', authenticate, asyncHandler(readNotifications));

// Reaction routes
router.post('/reactions', authenticate, validate(reactionSchema), asyncHandler(toggleReaction));
router.get('/reactions', validate(getReactionsSchema), asyncHandler(getReactions));

// Vote routes
router.post('/vote', authenticate, validate(voteSchema), asyncHandler(vote));
router.delete('/vote', authenticate, validate(removeVoteSchema), asyncHandler(removeVote));

export default router;
