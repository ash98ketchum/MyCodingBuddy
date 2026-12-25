// backend/src/workers/submission.worker.ts
//
// Submission job processor.
// Reads jobs from the Bull queue, submits each test case to the self-hosted
// Judge0 instance via the centralised judge0Client service, evaluates results,
// and writes the final verdict to the database + emits it over WebSocket.
//
// Runs inside the API process in development, or standalone via `npm run worker`.

import { Prisma, Verdict } from '@prisma/client';
import { config } from '@/config';
import prisma from '@/config/database';
import { submissionQueue } from '@/services/judge.service';
import { judge0Client, JUDGE0_STATUS, resolveLimits } from '@/services/judge0Client.service';
import { problemLoader } from '@/services/problemLoader.service';
import { updateParticipantScore } from '@/services/contest.service';
import { getSocketIO, initSocketEmitter } from '@/socket';
import { evaluateCustomRun, evaluateResults, JUDGE_FAILURE_MESSAGE } from './testResults';
import { lockUser, recordSolve } from './userProgress';

const UNJUDGED: Verdict[] = [Verdict.QUEUED, Verdict.PENDING];

const loadSubmission = (id: string) =>
    prisma.submission.findUnique({
        where: { id },
        include: {
            problem: {
                select: {
                    id: true,
                    slug: true,
                    rating: true,
                    timeLimit: true,
                    memoryLimit: true,
                    sampleInput: true,
                    sampleOutput: true,
                },
            },
        },
    });

type LoadedSubmission = NonNullable<Awaited<ReturnType<typeof loadSubmission>>>;

const emitCompleted = (submissionId: string, payload: Record<string, any>) => {
    const io = getSocketIO();
    if (!io) return;
    const event = { submissionId, ...payload };
    io.to(`submission_${submissionId}`).emit('submission:completed', event);
    io.to(`submission_${submissionId}`).emit('submission_complete', event); // legacy alias
};

/** Saves the verdict and its side effects once, however many times the job runs. */
const saveVerdict = (submission: LoadedSubmission, data: Prisma.SubmissionUpdateManyMutationInput) =>
    prisma.$transaction(async (tx) => {
        await lockUser(tx, submission.userId);

        const { count } = await tx.submission.updateMany({
            where: { id: submission.id, verdict: { in: UNJUDGED } },
            data,
        });
        if (count === 0 || submission.isSampleRun) return;

        const accepted = data.verdict === Verdict.ACCEPTED;
        if (accepted) await recordSolve(tx, submission, submission.problem.rating);

        await tx.problem.update({
            where: { id: submission.problemId },
            data: {
                submissionCount: { increment: 1 },
                ...(accepted && { acceptedCount: { increment: 1 } }),
            },
        });
    });

const judge = async (submission: LoadedSubmission, jobData: any) => {
    const { code, language, sampleOnly, customInput } = jobData;
    const { problem } = submission;
    const isCustom = typeof customInput === 'string';
    const limits = { timeLimitMs: problem.timeLimit, memoryLimitMb: problem.memoryLimit };
    const memoryLimitKb = resolveLimits(limits).memory_limit;

    const testCases = isCustom
        ? [{ input: customInput, isSample: false }]
        : await problemLoader.getTestCases(problem, !!sampleOnly);
    if (testCases.length === 0) {
        throw new Error(`No test cases found for problem: ${problem.slug}`);
    }

    const results = await judge0Client.runBatch(code, language, testCases, limits);
    console.log(`📤 [Worker] Got ${results.length} results from Judge0 for ${submission.id}`);

    const broken = results.find((r) => r.status.id === JUDGE0_STATUS.INTERNAL_ERROR);
    if (broken) throw new Error(`Judge0 internal error: ${broken.message || broken.status.description}`);

    if (process.env.JUDGE_DEBUG === 'true') {
        results.forEach((r, i) =>
            console.log(`[Judge0 Debug] Case ${i + 1}: status=${r.status.id} time=${r.time}s memory=${r.memory}KB`)
        );
    }

    const { verdict, errorMessage, testResults } = isCustom
        ? evaluateCustomRun(results[0], customInput, memoryLimitKb)
        : evaluateResults(results, testCases as any, memoryLimitKb);

    const passed = testResults.filter((r) => r.passed).length;

    await saveVerdict(submission, {
        verdict,
        // The slowest test, because that is what the time limit applies to
        executionTime: Math.round(Math.max(...testResults.map((r) => r.executionTime))),
        memoryUsed: Math.round(Math.max(...testResults.map((r) => r.memoryUsed))),
        testCasesPassed: passed,
        totalTestCases: testResults.length,
        score: Math.round((passed / testResults.length) * 100),
        stdout: results[0].stdout ?? null,
        stderr: results[0].stderr ?? null,
        compileOutput: results[0].compile_output ?? null,
        errorMessage: errorMessage || null,
        testResults: testResults as any,
    });

    console.log(`🏁 [Worker] ${submission.id} done — ${verdict} (${passed}/${testResults.length})`);
};

submissionQueue.process(config.judge.workers, async (job: any) => {
    const { submissionId } = job.data;

    let submission = await loadSubmission(submissionId);
    if (!submission) {
        console.warn(`⚠️  [Worker] Submission ${submissionId} not found — skipping stale job`);
        return;
    }

    // A retry can arrive after the verdict was saved; only the steps below are left then
    if (UNJUDGED.includes(submission.verdict)) {
        console.log(`🔄 [Worker] Processing ${submissionId} | problem: ${submission.problem.slug} | sample: ${submission.isSampleRun}`);
        await judge(submission, job.data);
        submission = await loadSubmission(submissionId);
        if (!submission) return;
    }

    emitCompleted(submissionId, {
        verdict: submission.verdict,
        executionTime: submission.executionTime,
        memoryUsed: submission.memoryUsed,
        score: submission.score,
        passedTests: submission.testCasesPassed,
        totalTestCases: submission.totalTestCases,
    });

    if (submission.contestId && !submission.isSampleRun) {
        await updateParticipantScore(submission.contestId, submission.userId);
    }
});

submissionQueue.on('failed', async (job: any) => {
    if (!job?.finishedOn) return; // Bull will retry

    const { submissionId } = job.data;
    try {
        const { count } = await prisma.submission.updateMany({
            where: { id: submissionId, verdict: { in: UNJUDGED } },
            data: { verdict: Verdict.RUNTIME_ERROR, errorMessage: JUDGE_FAILURE_MESSAGE },
        });
        if (count > 0) {
            emitCompleted(submissionId, {
                verdict: Verdict.RUNTIME_ERROR,
                judgeError: true,
                error: JUDGE_FAILURE_MESSAGE,
            });
        }
    } catch (error) {
        console.error(`❌ [Worker] Could not record failure of ${submissionId}:`, error);
    }
});

if (require.main === module) {
    problemLoader.initialize();
    initSocketEmitter();

    process.on('SIGTERM', async () => {
        console.log('SIGTERM received, finishing active submissions');
        await submissionQueue.close();
        await prisma.$disconnect();
        process.exit(0);
    });
}

console.log('🚀 [Worker] Submission Worker Started');
