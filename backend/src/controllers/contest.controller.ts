// backend/src/controllers/contest.controller.ts
import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/error';
import * as contestService from '../services/contest.service';

// ─── Validation ───────────────────────────────────────────────────────────────

const dateTime = z
    .string({ required_error: 'Start and end times are required' })
    .datetime({ offset: true, message: 'Dates must be ISO 8601 with a timezone' })
    .transform((value) => new Date(value));

const problemList = z
    .array(
        z.object({
            problemId: z.string().min(1),
            order: z.number().int().min(1).max(100),
            points: z.number().int().min(1).max(10000).default(100),
        }),
        { required_error: 'Add at least one problem' }
    )
    .min(1, 'Add at least one problem')
    .max(26, 'A contest can have at most 26 problems')
    .refine((list) => new Set(list.map((p) => p.problemId)).size === list.length, 'A problem was added twice')
    .refine((list) => new Set(list.map((p) => p.order)).size === list.length, 'Two problems have the same order');

const contestSchema = z.object({
    title: z.string({ required_error: 'Title is required' }).trim().min(3, 'Title is too short').max(150, 'Title is too long'),
    description: z.string().trim().max(5000, 'Description is too long').nullish(),
    startTime: dateTime,
    endTime: dateTime,
    duration: z.number().int().positive().optional(),
    contestType: z.enum(['WEEKLY_START', 'WEEKLY_END', 'CUSTOM']).optional(),
    isPublic: z.boolean().optional(),
    isPremium: z.boolean().optional(),
    ratingChange: z.boolean().optional(),
    bannerImage: z.string().url().regex(/^https?:\/\//, 'Banner must be an http(s) link').nullish(),
    problemIds: problemList,
});

const contestUpdateSchema = contestSchema.partial().extend({
    status: z.enum(['UPCOMING', 'CANCELLED']).optional(),
});

const listSchema = z.object({
    status: z.enum(['UPCOMING', 'ACTIVE', 'ENDED', 'CANCELLED']).optional(),
    type: z.enum(['WEEKLY_START', 'WEEKLY_END', 'CUSTOM']).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
});

const announcementSchema = z.object({
    title: z.string({ required_error: 'Title and message are required' }).trim().min(1, 'Title and message are required').max(200),
    message: z.string({ required_error: 'Title and message are required' }).trim().min(1, 'Title and message are required').max(5000),
});

const banSchema = z.object({ reason: z.string().trim().max(500, 'Reason is too long').optional() });

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
    const result = schema.safeParse(data ?? {});
    if (!result.success) {
        const [issue] = result.error.issues;
        const field = issue.path.join('.');
        throw new AppError(field ? `${field}: ${issue.message}` : issue.message, 400);
    }
    return result.data;
}

type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;

const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

const param = (req: AuthRequest, name: string) => req.params[name] as string;

// ─── Public Endpoints ─────────────────────────────────────────────────────────

// GET /api/contests
export const listContests = handle(async (req, res) => {
    const filters = parse(listSchema, req.query) as contestService.ContestFilters;
    const result = await contestService.listContests(filters, req.user);
    res.json({ success: true, data: result.contests, pagination: result.pagination });
});

// GET /api/contests/:slug
export const getContest = handle(async (req, res) => {
    const contest = await contestService.getContestBySlug(param(req, 'slug'), req.user);
    res.json({ success: true, data: contest });
});

// GET /api/contests/:id/leaderboard
export const getLeaderboard = handle(async (req, res) => {
    const leaderboard = await contestService.getContestLeaderboard(param(req, 'id'), req.user);
    res.json({ success: true, data: leaderboard });
});

// GET /api/contests/:id/announcements
export const getAnnouncements = handle(async (req, res) => {
    const announcements = await contestService.getAnnouncements(param(req, 'id'), req.user);
    res.json({ success: true, data: announcements });
});

// ─── User Endpoints ───────────────────────────────────────────────────────────

// POST /api/contests/:id/register
export const registerForContest = handle(async (req, res) => {
    const participant = await contestService.registerForContest(param(req, 'id'), req.user!);
    res.status(201).json({ success: true, data: participant });
});

// DELETE /api/contests/:id/register
export const unregisterFromContest = handle(async (req, res) => {
    await contestService.unregisterFromContest(param(req, 'id'), req.user!);
    res.json({ success: true, message: 'Unregistered from contest' });
});

// GET /api/contests/:id/my-status
export const getMyStatus = handle(async (req, res) => {
    const status = await contestService.getUserContestStatus(param(req, 'id'), req.user!);
    res.json({ success: true, data: status });
});

// ─── Admin Endpoints ──────────────────────────────────────────────────────────

// POST /api/contests
export const createContest = handle(async (req, res) => {
    const input = parse(contestSchema, req.body) as contestService.ContestInput;
    res.status(201).json({ success: true, data: await contestService.createContest(input) });
});

// PUT /api/contests/:id
export const updateContest = handle(async (req, res) => {
    const input = parse(contestUpdateSchema, req.body) as contestService.ContestUpdate;
    res.json({ success: true, data: await contestService.updateContest(param(req, 'id'), input) });
});

// DELETE /api/contests/:id
export const deleteContest = handle(async (req, res) => {
    await contestService.deleteContest(param(req, 'id'));
    res.json({ success: true, message: 'Contest deleted' });
});

// POST /api/contests/:id/announcements
export const sendAnnouncement = handle(async (req, res) => {
    const { title, message } = parse(announcementSchema, req.body);
    const announcement = await contestService.sendAnnouncement(param(req, 'id'), title, message);
    res.status(201).json({ success: true, data: announcement });
});

// GET /api/contests/:id/participants
export const getContestParticipants = handle(async (req, res) => {
    const participants = await contestService.getContestParticipants(param(req, 'id'));
    res.json({ success: true, data: participants });
});

// POST /api/contests/:id/participants/:userId/ban
export const banParticipant = handle(async (req, res) => {
    const { reason } = parse(banSchema, req.body);
    const result = await contestService.banParticipant(param(req, 'id'), param(req, 'userId'), reason);
    res.json({ success: true, data: result, message: 'Participant banned' });
});

// DELETE /api/contests/:id/participants/:userId/ban
export const unbanParticipant = handle(async (req, res) => {
    const result = await contestService.unbanParticipant(param(req, 'id'), param(req, 'userId'));
    res.json({ success: true, data: result, message: 'Participant unbanned' });
});

// GET /api/contests/:id/participants/:userId/solutions
export const getParticipantSolutions = handle(async (req, res) => {
    const result = await contestService.getParticipantSolutions(param(req, 'id'), param(req, 'userId'));
    res.json({ success: true, data: result });
});
