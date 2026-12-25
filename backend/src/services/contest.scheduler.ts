// backend/src/services/contest.scheduler.ts
import cron from 'node-cron';
import { Difficulty } from '@prisma/client';
import prisma from '../config/database';
import { emitToContest, finalizeContest, isUniqueViolation } from './contest.service';
import { sendContestReminders } from './contestReminder.service';
import { problemLoader } from './problemLoader.service';
import { publicProblem, releaseProblems } from './problemVisibility.service';

const TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // India has no daylight saving
const DAY_MS = 24 * 60 * 60 * 1000;
const START_HOUR_IST = 20;
const DURATION_MINUTES = 120;
const END_BUFFER_MS = 5000; // lets submissions accepted in the last moment reach the database

const MONDAY = 1;
const FRIDAY = 5;

// ─── Auto-create Monday & Friday contests ─────────────────────────────────────

/** Midnight in India on the next given weekday, never today. */
function nextIstMidnight(weekday: number, now: Date) {
    const ist = new Date(now.getTime() + IST_OFFSET_MS);
    const daysAhead = (weekday - ist.getUTCDay() + 7) % 7 || 7;
    const midnight = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + daysAhead);
    return new Date(midnight - IST_OFFSET_MS);
}

/**
 * Runs every Sunday at 11:00 PM IST.
 * Creates the next Monday (WEEKLY_START) and Friday (WEEKLY_END) contests
 * if they don't already exist for that week.
 */
async function createWeeklyContests(now = new Date()) {
    console.log('🏆 [Contest Scheduler] Creating weekly contests...');

    await createAutoContest(
        'Start of the Week Challenge',
        'WEEKLY_START',
        nextIstMidnight(MONDAY, now),
        'Kick off the week with competitive coding! Solve problems and climb the leaderboard.'
    );
    await createAutoContest(
        'End of the Week Showdown',
        'WEEKLY_END',
        nextIstMidnight(FRIDAY, now),
        'Close out the week with a final challenge! Compete against your peers and finish strong.'
    );
}

async function pickProblems(difficulty: Difficulty, count: number, points: number) {
    const problems = await prisma.problem.findMany({
        where: {
            difficulty,
            isPremium: false,
            // Hidden problems are kept for the contests an admin picks them for
            AND: [publicProblem(), { OR: [{ slug: { in: problemLoader.getAllSlugs() } }, { testCases: { some: {} } }] }],
        },
        select: { id: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
    });
    return problems
        .map((p) => ({ problemId: p.id, points, sort: Math.random() }))
        .sort((a, b) => a.sort - b.sort)
        .slice(0, count);
}

async function createAutoContest(
    title: string,
    type: 'WEEKLY_START' | 'WEEKLY_END',
    dayStart: Date,
    description: string
) {
    const existing = await prisma.contest.findFirst({
        where: { contestType: type, startTime: { gte: dayStart, lt: new Date(dayStart.getTime() + DAY_MS) } },
    });
    if (existing) return;

    const startTime = new Date(dayStart.getTime() + START_HOUR_IST * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + DURATION_MINUTES * 60 * 1000);
    const dateStr = new Date(startTime.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

    const problems = [
        ...(await pickProblems('EASY', 2, 100)),
        ...(await pickProblems('MEDIUM', 2, 200)),
        ...(await pickProblems('HARD', 1, 300)),
    ].map(({ problemId, points }, i) => ({ problemId, points, order: i + 1 }));

    if (problems.length === 0) {
        console.warn(`⚠️  [Contest Scheduler] No problems available for ${title}, skipping.`);
        return;
    }

    try {
        await prisma.contest.create({
            data: {
                title: `${title} — ${dateStr}`,
                slug: `${type.toLowerCase().replace('_', '-')}-${dateStr}`,
                description,
                startTime,
                endTime,
                duration: DURATION_MINUTES,
                contestType: type,
                problems: { create: problems },
            },
        });
        console.log(`✅ [Contest Scheduler] Created ${type} contest for ${dateStr}`);
    } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        console.log(`ℹ️  [Contest Scheduler] ${type} contest for ${dateStr} already exists`);
    }
}

// ─── Status Transitions ─────────────────────────────────────────────────────

/**
 * Runs every minute. Transitions:
 *   UPCOMING → ACTIVE  when startTime passes
 *   any      → ENDED   when endTime passes and finalizeContest succeeds;
 *                      until then the contest stays put and is retried next minute
 */
async function transitionContestStatuses() {
    const now = new Date();
    await releaseProblems();

    const toActivate = await prisma.contest.findMany({
        where: { status: 'UPCOMING', startTime: { lte: now }, endTime: { gt: now } },
        select: { id: true, title: true },
    });
    for (const c of toActivate) {
        const { count } = await prisma.contest.updateMany({
            where: { id: c.id, status: 'UPCOMING', startTime: { lte: now } },
            data: { status: 'ACTIVE' },
        });
        if (count === 0) continue;
        console.log(`🟢 [Contest] ${c.title} is now ACTIVE`);
        emitToContest(c.id, 'contest_started', { title: c.title });
    }

    const toEnd = await prisma.contest.findMany({
        where: { status: { in: ['UPCOMING', 'ACTIVE'] }, endTime: { lte: new Date(now.getTime() - END_BUFFER_MS) } },
        select: { id: true, title: true },
    });
    for (const c of toEnd) {
        try {
            if (!(await finalizeContest(c.id))) continue;
            console.log(`🔴 [Contest] ${c.title} has ENDED, results are final`);
            emitToContest(c.id, 'contest_ended', { title: c.title });
        } catch (err) {
            console.error(`❌ [Contest] Finalization failed for ${c.title}, will retry:`, err);
        }
    }
}

// ─── Initialize Scheduler ────────────────────────────────────────────────────

export function initContestScheduler() {
    console.log('🏆 [Contest Scheduler] Initializing...');

    // Create weekly contests every Sunday at 11 PM IST
    cron.schedule('0 23 * * 0', async () => {
        try {
            await createWeeklyContests();
        } catch (err) {
            console.error('❌ [Contest Scheduler] Failed to create weekly contests:', err);
        }
    }, { timezone: TIMEZONE });

    // Transition contest statuses every minute
    cron.schedule('* * * * *', async () => {
        try {
            await transitionContestStatuses();
        } catch (err) {
            console.error('❌ [Contest Scheduler] Status transition error:', err);
        }
    });

    // Slow mail servers must not hold up the status transitions, so reminders have their own job
    let sending = false;
    cron.schedule('* * * * *', async () => {
        if (sending) return;
        sending = true;
        try {
            await sendContestReminders();
        } catch (err) {
            console.error('❌ [Contest Scheduler] Reminder error:', err);
        } finally {
            sending = false;
        }
    });

    // Run an initial check right away
    transitionContestStatuses().catch(console.error);

    console.log('✅ [Contest Scheduler] Scheduled: weekly creation (Sun 11PM IST) + status checks (every min)');
}

// Export for manual triggering (admin or testing)
export { createWeeklyContests, transitionContestStatuses };
