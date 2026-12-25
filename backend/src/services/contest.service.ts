// backend/src/services/contest.service.ts
import { randomBytes } from 'crypto';
import { Contest, ContestStatus, ContestType, Prisma, Verdict } from '@prisma/client';
import prisma from '../config/database';
import redis from '../config/redis';
import { AppError } from '../middleware/error';
import { getSocketIO } from '../socket';
import { presentSubmission } from '../workers/testResults';
import { findContestsWithKnownProblems, releaseProblems } from './problemVisibility.service';

const LEADERBOARD_CACHE_TTL = 10; // seconds
const DEFAULT_RATING = 1200;
const JUDGING_GRACE_MS = 5 * 60 * 1000;
const TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

type Tx = Prisma.TransactionClient;

export interface Viewer {
    userId: string;
    role: string;
}

export interface ContestProblemInput {
    problemId: string;
    order: number;
    points: number;
}

export interface ContestInput {
    title: string;
    description?: string | null;
    startTime: Date;
    endTime: Date;
    duration?: number;
    contestType?: ContestType;
    isPublic?: boolean;
    isPremium?: boolean;
    ratingChange?: boolean;
    bannerImage?: string | null;
    problemIds: ContestProblemInput[];
}

export interface ContestFilters {
    status?: ContestStatus;
    type?: ContestType;
    page: number;
    limit: number;
}

export type ContestUpdate = Partial<ContestInput> & { status?: 'UPCOMING' | 'CANCELLED' };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function slugify(text: string): string {
    return (
        text
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)+/g, '')
            .slice(0, 80) || 'contest'
    );
}

const isAdmin = (viewer?: Viewer) => viewer?.role === 'ADMIN';

export const isUniqueViolation = (err: unknown) =>
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** The stored status lags by up to a minute, so what users see is derived from the clock. */
function currentStatus(contest: Pick<Contest, 'status' | 'startTime' | 'endTime'>): ContestStatus {
    if (contest.status === 'CANCELLED' || contest.status === 'ENDED') return contest.status;
    const now = Date.now();
    if (now < contest.startTime.getTime()) return 'UPCOMING';
    return now < contest.endTime.getTime() ? 'ACTIVE' : 'ENDED';
}

/** `finalized` means final ranks and ratings are in; the stored status only becomes ENDED then. */
const withStatus = <T extends Contest>(contest: T) => ({
    ...contest,
    status: currentStatus(contest),
    finalized: contest.status === 'ENDED',
});

/**
 * Ratings only change when nobody could have read the problems before the start. The answer
 * can change until the contest is finalized, which saves it, so older results stay as they are.
 */
async function present<T extends Contest>(contests: T[]) {
    const open = contests.filter((c) => c.ratingChange && c.status !== 'ENDED').map((c) => c.id);
    const known = await findContestsWithKnownProblems(open);
    return contests.map((c) => ({ ...withStatus(c), ratingChange: c.ratingChange && !known.has(c.id) }));
}

const presentOne = async <T extends Contest>(contest: T) => (await present([contest]))[0];

const hasStarted = (contest: Contest) => ['ACTIVE', 'ENDED'].includes(currentStatus(contest));

function statusFilter(status: ContestStatus): Prisma.ContestWhereInput {
    const now = new Date();
    switch (status) {
        case 'UPCOMING':
            return { status: { in: ['UPCOMING', 'ACTIVE'] }, startTime: { gt: now } };
        case 'ACTIVE':
            return { status: { in: ['UPCOMING', 'ACTIVE'] }, startTime: { lte: now }, endTime: { gt: now } };
        case 'ENDED':
            return { OR: [{ status: 'ENDED' }, { status: { in: ['UPCOMING', 'ACTIVE'] }, endTime: { lte: now } }] };
        default:
            return { status };
    }
}

async function findContest(id: string, viewer?: Viewer) {
    const contest = await prisma.contest.findUnique({ where: { id } });
    if (!contest || (!contest.isPublic && !isAdmin(viewer))) throw new AppError('Contest not found', 404);
    return contest;
}

async function assertContestExists(id: string) {
    if ((await prisma.contest.count({ where: { id } })) === 0) throw new AppError('Contest not found', 404);
}

/** Serialises everything that changes standings: finalizing, bans and edits. */
async function lockContest(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM "Contest" WHERE id = ${id} FOR NO KEY UPDATE`;
    const contest = await tx.contest.findUnique({ where: { id }, include: { problems: true } });
    if (!contest) throw new AppError('Contest not found', 404);
    return contest;
}

const leaderboardKey = (contestId: string) => `contest_leaderboard:${contestId}`;
const cache = () => (redis?.status === 'ready' ? redis : null);

async function clearLeaderboardCache(contestId: string) {
    try {
        await cache()?.del(leaderboardKey(contestId));
    } catch (_) { }
}

export function emitToContest(contestId: string, event: string, payload: Record<string, unknown>) {
    try {
        getSocketIO()?.to(`contest_${contestId}`).emit(event, { contestId, ...payload });
    } catch (err) {
        console.error(`❌ [Contest] Could not emit ${event}:`, err);
    }
}

function checkSchedule(startTime: Date, endTime: Date, duration?: number) {
    const minutes = Math.round((endTime.getTime() - startTime.getTime()) / 60000);
    if (minutes < 1) throw new AppError('End time must be after the start time', 400);
    if (duration !== undefined && duration !== minutes) {
        throw new AppError(`Duration must match the start and end times (${minutes} minutes)`, 400);
    }
    return minutes;
}

async function checkProblemsExist(problems: ContestProblemInput[]) {
    const ids = problems.map((p) => p.problemId);
    const found = await prisma.problem.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new AppError('One or more problems do not exist', 400);
}

// ─── Scoring ──────────────────────────────────────────────────────────────────

// The judge stores per-test results for every real run, so a runtime error without
// them is the judge failing, not the contestant's code.
const REAL_ATTEMPT: Prisma.SubmissionWhereInput = {
    isSampleRun: false,
    NOT: { verdict: 'RUNTIME_ERROR', testResults: { equals: Prisma.DbNull } },
};
const COUNTED_SUBMISSION: Prisma.SubmissionWhereInput = {
    ...REAL_ATTEMPT,
    verdict: { notIn: ['PENDING', 'QUEUED'] },
};

const SUBMISSION_FIELDS = { userId: true, problemId: true, verdict: true, createdAt: true } as const;

type ScoredContest = Pick<Contest, 'id' | 'startTime' | 'endTime'> & {
    problems: { problemId: string; points: number }[];
};
type ScoredSubmission = { userId: string; problemId: string; verdict: Verdict; createdAt: Date };

/** `submissions` must be one participant's, oldest first. */
function scoreSubmissions(contest: ScoredContest, submissions: ScoredSubmission[]) {
    const start = contest.startTime.getTime();
    const length = contest.endTime.getTime() - start;
    const problemStatus: Record<string, { solved: boolean; attempts: number; time?: number }> = {};
    let score = 0;
    let penalty = 0;
    let problemsSolved = 0;

    for (const { problemId, points } of contest.problems) {
        const tries = submissions.filter((s) => s.problemId === problemId);
        const wrongAttempts = tries.findIndex((s) => s.verdict === 'ACCEPTED');
        if (wrongAttempts === -1) {
            problemStatus[problemId] = { solved: false, attempts: tries.length };
            continue;
        }

        const solveTimeMs = tries[wrongAttempts].createdAt.getTime() - start;
        const minutes = Math.floor(solveTimeMs / 60000);
        const timeBonus = solveTimeMs / length <= 0.25 ? Math.floor(points * 0.1) : 0;

        score += points + timeBonus - wrongAttempts * 5;
        penalty += minutes + wrongAttempts * 10;
        problemsSolved++;
        problemStatus[problemId] = { solved: true, attempts: wrongAttempts + 1, time: minutes };
    }

    return { score: Math.max(0, score), penalty, problemsSolved, problemStatus };
}

/** Everyone who is not banned, best first. Ties share a rank; people who never submitted have none. */
async function getStandings(db: Tx, contest: ScoredContest) {
    const [participants, submissions] = await Promise.all([
        db.contestParticipant.findMany({
            where: { contestId: contest.id, isBanned: false },
            include: { user: { select: { id: true, username: true, avatar: true, rating: true } } },
            orderBy: { registeredAt: 'asc' },
        }),
        db.submission.findMany({
            where: { contestId: contest.id, ...COUNTED_SUBMISSION },
            select: SUBMISSION_FIELDS,
            orderBy: { createdAt: 'asc' },
        }),
    ]);

    const byUser = new Map<string, ScoredSubmission[]>();
    for (const s of submissions) {
        if (!byUser.has(s.userId)) byUser.set(s.userId, []);
        byUser.get(s.userId)!.push(s);
    }

    const standings = participants
        .map((participant) => ({
            participant,
            submitted: byUser.has(participant.userId),
            rank: null as number | null,
            ...scoreSubmissions(contest, byUser.get(participant.userId) ?? []),
        }))
        .sort((a, b) => Number(b.submitted) - Number(a.submitted) || b.score - a.score || a.penalty - b.penalty);

    standings.forEach((row, i) => {
        if (!row.submitted) return;
        const prev = standings[i - 1];
        row.rank = prev && prev.score === row.score && prev.penalty === row.penalty ? prev.rank : i + 1;
    });

    return standings;
}

type Standings = Awaited<ReturnType<typeof getStandings>>;

async function saveStandings(tx: Tx, standings: Standings) {
    if (standings.length === 0) return;
    await tx.$executeRaw`
        UPDATE "ContestParticipant" AS p
        SET score = v.score, penalty = v.penalty, "problemsSolved" = v.solved, rank = NULLIF(v.rank, 0)
        FROM unnest(
            ${standings.map((s) => s.participant.id)}::text[],
            ${standings.map((s) => s.score)}::int[],
            ${standings.map((s) => s.penalty)}::int[],
            ${standings.map((s) => s.problemsSolved)}::int[],
            ${standings.map((s) => s.rank ?? 0)}::int[]
        ) AS v(id, score, penalty, solved, rank)
        WHERE p.id = v.id`;
}

/** Simplified Elo-style change based on where the rank falls among everyone who submitted. */
function getRatingChange(rank: number, total: number) {
    if (total < 2) return 0;
    const percentile = rank / total;
    if (percentile <= 0.3) return Math.round(30 - percentile * 50);
    if (percentile <= 0.7) return Math.round(5 - (percentile - 0.3) * 25);
    return -Math.round(10 + (percentile - 0.7) * 33);
}

async function applyRatingChanges(tx: Tx, changes: { participantId: string; userId: string; change: number }[]) {
    if (changes.length === 0) return;
    const values = changes.map((c) => c.change);
    await tx.$executeRaw`
        UPDATE "ContestParticipant" AS p SET "ratingChange" = v.change
        FROM unnest(${changes.map((c) => c.participantId)}::text[], ${values}::int[]) AS v(id, change)
        WHERE p.id = v.id`;
    await tx.$executeRaw`
        UPDATE "User" AS u SET rating = GREATEST(0, COALESCE(u.rating, ${DEFAULT_RATING}::int) + v.change)
        FROM unnest(${changes.map((c) => c.userId)}::text[], ${values}::int[]) AS v(id, change)
        WHERE u.id = v.id`;
    const users = await tx.user.findMany({
        where: { id: { in: changes.filter((c) => c.change !== 0).map((c) => c.userId) } },
        select: { id: true, rating: true },
    });
    await tx.ratingRecord.createMany({ data: users.map((user) => ({ userId: user.id, rating: user.rating! })) });
}

function toRatingChanges(standings: Standings) {
    const ranked = standings.filter((s) => s.rank !== null);
    return ranked.map((s) => ({
        participantId: s.participant.id,
        userId: s.participant.userId,
        change: getRatingChange(s.rank!, ranked.length),
    }));
}

// ─── List Contests ────────────────────────────────────────────────────────────

export async function listContests(filters: ContestFilters, viewer?: Viewer) {
    const { status, type, page, limit } = filters;
    const where: Prisma.ContestWhereInput = {
        ...(status && statusFilter(status)),
        ...(type && { contestType: type }),
        ...(!isAdmin(viewer) && { isPublic: true }),
    };

    const [contests, total] = await Promise.all([
        prisma.contest.findMany({
            where,
            include: {
                _count: { select: { participants: true, problems: true } },
                participants: { where: { userId: viewer?.userId ?? '' }, select: { id: true } },
            },
            orderBy: { startTime: status === 'UPCOMING' ? 'asc' : 'desc' },
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.contest.count({ where }),
    ]);

    return {
        contests: (await present(contests)).map(({ participants, ...contest }) => ({
            ...contest,
            isRegistered: participants.length > 0,
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    };
}

// ─── Get Contest Detail ───────────────────────────────────────────────────────

export async function getContestBySlug(slug: string, viewer?: Viewer) {
    const contest = await prisma.contest.findUnique({
        where: { slug },
        include: {
            problems: {
                include: { problem: { select: { id: true, title: true, slug: true, difficulty: true, tags: true, publicAt: true } } },
                orderBy: { order: 'asc' },
            },
            _count: { select: { participants: true, problems: true } },
        },
    });
    if (!contest || (!contest.isPublic && !isAdmin(viewer))) throw new AppError('Contest not found', 404);

    const participantInfo = viewer
        ? await prisma.contestParticipant.findUnique({
            where: { contestId_userId: { contestId: contest.id, userId: viewer.userId } },
        })
        : null;

    return {
        ...(await presentOne(contest)),
        problems: hasStarted(contest) || isAdmin(viewer)
            ? contest.problems.map(({ problem: { publicAt, ...problem }, ...rest }) => ({
                ...rest,
                problem: { ...problem, isHidden: publicAt === null },
            }))
            : [],
        isRegistered: !!participantInfo,
        participantInfo,
        serverTime: new Date(),
    };
}

// ─── Create Contest (Admin) ───────────────────────────────────────────────────

export async function createContest(data: ContestInput) {
    const { problemIds, ...fields } = data;
    const duration = checkSchedule(data.startTime, data.endTime, data.duration);
    if (data.endTime <= new Date()) throw new AppError('End time must be in the future', 400);
    await checkProblemsExist(problemIds);

    for (let attempt = 1; ; attempt++) {
        try {
            const contest = await prisma.contest.create({
                data: {
                    ...fields,
                    slug: `${slugify(data.title)}-${randomBytes(3).toString('hex')}`,
                    duration,
                    problems: { create: problemIds },
                },
                include: {
                    problems: { include: { problem: { select: { id: true, title: true, slug: true, difficulty: true } } } },
                    _count: { select: { participants: true } },
                },
            });
            return await presentOne(contest);
        } catch (err) {
            if (!isUniqueViolation(err) || attempt === 3) throw err;
        }
    }
}

// ─── Update Contest (Admin) ───────────────────────────────────────────────────

export async function updateContest(id: string, data: ContestUpdate) {
    const { problemIds, status, duration, ...fields } = data;
    if (problemIds) await checkProblemsExist(problemIds);

    const updated = await prisma.$transaction(async (tx) => {
        const contest = await lockContest(tx, id);
        await releaseProblems(tx);
        const phase = currentStatus(contest);
        const startTime = data.startTime ?? contest.startTime;
        const endTime = data.endTime ?? contest.endTime;
        const startChanged = startTime.getTime() !== contest.startTime.getTime();
        const endChanged = endTime.getTime() !== contest.endTime.getTime();

        if (phase === 'ENDED' && (startChanged || endChanged || problemIds || status || data.ratingChange !== undefined)) {
            throw new AppError('The schedule, problems and rating of a finished contest cannot be changed', 409);
        }
        if (phase === 'ACTIVE' && (startChanged || problemIds)) {
            throw new AppError('The start time and problems cannot be changed once the contest has started', 409);
        }
        if ((endChanged || status === 'UPCOMING') && endTime <= new Date()) throw new AppError('End time must be in the future', 400);

        return tx.contest.update({
            where: { id },
            data: {
                ...fields,
                ...((startChanged || endChanged || duration !== undefined) && {
                    duration: checkSchedule(startTime, endTime, duration),
                }),
                ...(status && (status === 'CANCELLED' || contest.status === 'CANCELLED') && { status }),
                ...(problemIds && { problems: { deleteMany: {}, create: problemIds } }),
            },
        });
    }, TX_OPTIONS);

    await clearLeaderboardCache(id);
    return presentOne(updated);
}

// ─── Delete Contest (Admin) ──────────────────────────────────────────────────

export async function deleteContest(id: string) {
    await releaseProblems();
    const { count } = await prisma.contest.deleteMany({ where: { id } });
    if (count === 0) throw new AppError('Contest not found', 404);
    await clearLeaderboardCache(id);
}

// ─── Register for Contest ─────────────────────────────────────────────────────

export async function registerForContest(contestId: string, viewer: Viewer) {
    const contest = await findContest(contestId, viewer);
    if (['ENDED', 'CANCELLED'].includes(currentStatus(contest))) {
        throw new AppError('Cannot register for a finished or cancelled contest', 400);
    }

    try {
        return await prisma.contestParticipant.create({ data: { contestId, userId: viewer.userId } });
    } catch (err) {
        if (isUniqueViolation(err)) throw new AppError('Already registered', 409);
        throw err;
    }
}

// ─── Unregister from Contest ──────────────────────────────────────────────────

export async function unregisterFromContest(contestId: string, viewer: Viewer) {
    const contest = await findContest(contestId, viewer);
    if (currentStatus(contest) !== 'UPCOMING') {
        throw new AppError('You can only unregister before the contest starts', 400);
    }

    // A banned participant keeps their row, otherwise registering again would lift the ban.
    const { count } = await prisma.contestParticipant.deleteMany({
        where: { contestId, userId: viewer.userId, isBanned: false },
    });
    if (count === 0) throw new AppError('You are not registered for this contest', 404);
}

// ─── Submission Guard ─────────────────────────────────────────────────────────

export async function assertCanSubmitToContest(contestId: string, userId: string, problemId: string): Promise<void> {
    const contest = await prisma.contest.findUnique({
        where: { id: contestId },
        include: {
            problems: { where: { problemId }, select: { id: true } },
            participants: { where: { userId }, select: { isBanned: true } },
        },
    });
    if (!contest) throw new AppError('Contest not found', 404);

    const status = currentStatus(contest);
    if (status === 'CANCELLED') throw new AppError('This contest was cancelled', 403);
    if (status === 'UPCOMING') throw new AppError('This contest has not started yet', 403);
    if (status === 'ENDED') throw new AppError('This contest has ended', 403);

    const [participant] = contest.participants;
    if (!participant) throw new AppError('Register for the contest before submitting', 403);
    if (participant.isBanned) throw new AppError('You have been banned from this contest', 403);
    if (contest.problems.length === 0) throw new AppError('This problem is not part of the contest', 400);
}

/** The running contest this problem belongs to, if this visitor may know about it. */
export async function findLiveContest(problemId: string, userId?: string) {
    const contest = await prisma.contest.findFirst({
        where: {
            ...statusFilter('ACTIVE'),
            problems: { some: { problemId } },
            OR: [{ isPublic: true }, ...(userId ? [{ participants: { some: { userId } } }] : [])],
        },
        select: { title: true, slug: true, endTime: true, problems: { where: { problemId }, select: { order: true } } },
    });
    if (!contest) return null;
    const { problems, ...rest } = contest;
    return { ...rest, order: problems[0].order };
}

/** Problems whose discussions stay closed because a contest is using them right now. */
export async function getLiveProblemIds() {
    const rows = await prisma.contestProblem.findMany({
        where: { contest: { ...statusFilter('ACTIVE'), isPublic: true } },
        select: { problemId: true },
    });
    return rows.map((row) => row.problemId);
}

/** Practice submissions would reveal verdicts without a penalty while a contest is running. */
export async function assertNotInLiveContest(userId: string, problemId: string): Promise<void> {
    const contest = await findLiveContest(problemId, userId);
    if (contest) {
        throw new AppError(
            `This problem is part of the live contest "${contest.title}". Submit it from the contest page, or here once the contest ends.`,
            403
        );
    }
}

// ─── Get User Status in Contest ───────────────────────────────────────────────

export async function getUserContestStatus(contestId: string, viewer: Viewer) {
    await findContest(contestId, viewer);
    const { userId } = viewer;

    const participant = await prisma.contestParticipant.findUnique({
        where: { contestId_userId: { contestId, userId } },
    });
    if (!participant) return { isRegistered: false, participant: null, submissions: [] };

    const submissions = await prisma.submission.findMany({
        where: { contestId, userId, ...REAL_ATTEMPT },
        select: { id: true, problemId: true, verdict: true, language: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
    });

    return {
        isRegistered: true,
        participant,
        submissions: submissions.map((s) => presentSubmission(s, isAdmin(viewer))),
    };
}

// ─── Contest Leaderboard ──────────────────────────────────────────────────────

async function buildLeaderboard(contestId: string) {
    const contest = await prisma.contest.findUniqueOrThrow({
        where: { id: contestId },
        include: {
            problems: { orderBy: { order: 'asc' }, include: { problem: { select: { title: true, difficulty: true } } } },
        },
    });
    const standings = await getStandings(prisma, contest);

    return {
        problems: hasStarted(contest)
            ? contest.problems.map((p) => ({ id: p.problemId, order: p.order, points: p.points, ...p.problem }))
            : [],
        rows: standings.map(({ participant, submitted, ...result }) => ({
            ...result,
            user: participant.user,
            ratingChange: participant.ratingChange,
            problemStatus: hasStarted(contest) ? result.problemStatus : {},
        })),
    };
}

export async function getContestLeaderboard(contestId: string, viewer?: Viewer) {
    const contest = await presentOne(await findContest(contestId, viewer));
    const key = leaderboardKey(contestId);

    let board: Awaited<ReturnType<typeof buildLeaderboard>> | null = null;
    try {
        const cached = await cache()?.get(key);
        if (cached) board = JSON.parse(cached);
    } catch (_) { }

    if (!board) {
        board = await buildLeaderboard(contestId);
        try {
            await cache()?.set(key, JSON.stringify(board), 'EX', LEADERBOARD_CACHE_TTL);
        } catch (_) { }
    }

    return { contest, ...board };
}

// ─── Update Participant Score ─────────────────────────────────────────────────

export async function updateParticipantScore(contestId: string, userId: string) {
    await prisma.$transaction(async (tx) => {
        const [locked] = await tx.$queryRaw<{ status: ContestStatus }[]>`
            SELECT status::text FROM "Contest" WHERE id = ${contestId} FOR SHARE`;
        if (!locked) return;

        // Locked so two verdicts arriving together cannot overwrite each other with an older total.
        const [participant] = await tx.$queryRaw<{ id: string; isBanned: boolean }[]>`
            SELECT id, "isBanned" FROM "ContestParticipant"
            WHERE "contestId" = ${contestId} AND "userId" = ${userId} FOR NO KEY UPDATE`;
        if (!participant || participant.isBanned) return;

        const contest = await tx.contest.findUniqueOrThrow({ where: { id: contestId }, include: { problems: true } });
        const submissions = await tx.submission.findMany({
            where: { contestId, userId, ...COUNTED_SUBMISSION },
            select: SUBMISSION_FIELDS,
            orderBy: { createdAt: 'asc' },
        });

        const { score, penalty, problemsSolved } = scoreSubmissions(contest, submissions);
        await tx.contestParticipant.update({
            where: { id: participant.id },
            data: { score, penalty, problemsSolved },
        });
    }, TX_OPTIONS);

    await clearLeaderboardCache(contestId);
}

// ─── Finalize Contest (final ranks and rating changes) ────────────────────────

/**
 * Ranks, ratings and the move to ENDED commit together under a row lock, so a second
 * call finds nothing to do and a crash leaves the contest ready to be retried.
 * Returns false when there is nothing to do yet or it was already done.
 */
export async function finalizeContest(contestId: string): Promise<boolean> {
    const finalized = await prisma.$transaction(async (tx) => {
        const contest = await lockContest(tx, contestId);
        if (contest.status === 'ENDED' || contest.status === 'CANCELLED') return false;

        const sinceEnd = Date.now() - contest.endTime.getTime();
        if (sinceEnd < 0) return false;

        const stillJudging = await tx.submission.count({
            where: { contestId, isSampleRun: false, verdict: { in: ['PENDING', 'QUEUED'] } },
        });
        if (stillJudging > 0 && sinceEnd < JUDGING_GRACE_MS) return false;

        const standings = await getStandings(tx, contest);
        await saveStandings(tx, standings);
        const ratingChange = contest.ratingChange && !(await findContestsWithKnownProblems([contestId], tx)).has(contestId);
        if (ratingChange) await applyRatingChanges(tx, toRatingChanges(standings));

        await tx.contest.update({ where: { id: contestId }, data: { status: 'ENDED', ratingChange } });
        return true;
    }, TX_OPTIONS);

    if (finalized) await clearLeaderboardCache(contestId);
    return finalized;
}

// ─── Announcements ────────────────────────────────────────────────────────────

export async function sendAnnouncement(contestId: string, title: string, message: string) {
    await assertContestExists(contestId);
    const announcement = await prisma.contestAnnouncement.create({ data: { contestId, title, message } });
    emitToContest(contestId, 'contest_announcement', { announcement });
    return announcement;
}

export async function getAnnouncements(contestId: string, viewer?: Viewer) {
    await findContest(contestId, viewer);
    return prisma.contestAnnouncement.findMany({
        where: { contestId },
        orderBy: { createdAt: 'desc' },
    });
}

// ─── Admin: Ban/Unban Participant ─────────────────────────────────────────────

const PARTICIPANT_USER = { select: { id: true, username: true, fullName: true } };

async function findParticipant(db: Tx, contestId: string, userId: string) {
    const participant = await db.contestParticipant.findUnique({
        where: { contestId_userId: { contestId, userId } },
        include: { user: PARTICIPANT_USER },
    });
    if (!participant) throw new AppError('Participant not found', 404);
    return participant;
}

export async function banParticipant(contestId: string, userId: string, reason?: string) {
    const updated = await prisma.$transaction(async (tx) => {
        const contest = await lockContest(tx, contestId);
        const participant = await findParticipant(tx, contestId, userId);

        if (participant.ratingChange !== 0) {
            await applyRatingChanges(tx, [
                { participantId: participant.id, userId, change: -participant.ratingChange },
            ]);
        }
        const banned = await tx.contestParticipant.update({
            where: { id: participant.id },
            data: {
                isBanned: true,
                bannedReason: reason || 'Cheating detected',
                score: 0,
                penalty: 0,
                rank: null,
                ratingChange: 0,
                problemsSolved: 0,
            },
            include: { user: PARTICIPANT_USER },
        });
        if (contest.status === 'ENDED') await saveStandings(tx, await getStandings(tx, contest));
        return banned;
    }, TX_OPTIONS);

    await clearLeaderboardCache(contestId);
    return updated;
}

export async function unbanParticipant(contestId: string, userId: string) {
    await prisma.$transaction(async (tx) => {
        const contest = await lockContest(tx, contestId);
        const participant = await findParticipant(tx, contestId, userId);
        if (!participant.isBanned) return;

        await tx.contestParticipant.update({
            where: { id: participant.id },
            data: { isBanned: false, bannedReason: null },
        });
        if (contest.status !== 'ENDED') return;

        const standings = await getStandings(tx, contest);
        await saveStandings(tx, standings);
        if (contest.ratingChange) {
            await applyRatingChanges(tx, toRatingChanges(standings).filter((c) => c.userId === userId));
        }
    }, TX_OPTIONS);

    await updateParticipantScore(contestId, userId);
    return findParticipant(prisma, contestId, userId);
}

// ─── Admin: View Participant Solutions ────────────────────────────────────────

export async function getParticipantSolutions(contestId: string, userId: string) {
    const participant = await findParticipant(prisma, contestId, userId);

    const submissions = await prisma.submission.findMany({
        where: { contestId, userId, isSampleRun: false },
        select: {
            id: true,
            code: true,
            language: true,
            verdict: true,
            testCasesPassed: true,
            totalTestCases: true,
            createdAt: true,
            problem: { select: { id: true, title: true, slug: true, difficulty: true } },
        },
        orderBy: { createdAt: 'desc' },
    });

    return { participant, submissions };
}

// ─── Admin: List Participants ─────────────────────────────────────────────────

export async function getContestParticipants(contestId: string) {
    await assertContestExists(contestId);
    return prisma.contestParticipant.findMany({
        where: { contestId },
        include: {
            user: { select: { id: true, username: true, fullName: true, email: true, avatar: true, rating: true } },
        },
        orderBy: [{ score: 'desc' }, { penalty: 'asc' }],
    });
}
