// backend/src/controllers/submission.controller.ts
import { Request, Response } from 'express';
import { Verdict } from '@prisma/client';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';
import { parseLimit, parsePagination } from '@/middleware/pagination';
import { addSubmissionToQueue } from '@/services/judge.service';
import { assertCanSubmitToContest, assertNotInLiveContest } from '@/services/contest.service';
import { problemLoader } from '@/services/problemLoader.service';
import { visibleProblem } from '@/services/problemVisibility.service';
import { presentSubmission } from '@/workers/testResults';
import { z } from 'zod';

const MAX_TEXT_BYTES = 65536;
const withinLimit = (s: string) => Buffer.byteLength(s) <= MAX_TEXT_BYTES;

const submissionSchema = z
  .object({
    problemId: z.string().cuid('Invalid problem ID'),
    code: z
      .string({ required_error: 'Code is required' })
      .min(1, 'Code cannot be empty')
      .refine(withinLimit, 'Code exceeds 64KB limit')
      .refine((s) => !s.includes('\0'), 'Code contains invalid characters'),
    language: z.enum(['CPP', 'C', 'JAVA', 'PYTHON', 'JAVASCRIPT'], { required_error: 'Invalid language' }),
    sampleOnly: z.boolean().optional().default(false),
    customInput: z
      .string()
      .refine(withinLimit, 'Custom input exceeds 64KB limit')
      .refine((s) => !s.includes('\0'), 'Custom input contains invalid characters')
      .optional(),
    contestId: z.string().cuid('Invalid contest ID').optional(),
  })
  .refine((data) => data.customInput === undefined || data.sampleOnly, {
    message: 'Custom input can only be used with Run',
  });

const submissionFilterSchema = z.object({
  problemId: z.string().optional(),
  verdict: z.nativeEnum(Verdict).optional(),
});

/** IDs of the problems the user has solved, of those only tried, and of those saved for later. */
export const getProgress = async (req: any, res: Response) => {
  const { userId } = req.user;
  const [rows, bookmarks] = await Promise.all([
    prisma.submission.groupBy({
      by: ['problemId', 'verdict'],
      where: { userId, isSampleRun: false, verdict: { notIn: ['QUEUED', 'PENDING'] } },
    }),
    prisma.bookmark.findMany({ where: { userId }, select: { problemId: true } }),
  ]);
  const solved = new Set(rows.filter((row) => row.verdict === 'ACCEPTED').map((row) => row.problemId));
  const attempted = new Set(rows.map((row) => row.problemId).filter((id) => !solved.has(id)));

  res.json({ success: true, data: { solved: [...solved], attempted: [...attempted], bookmarked: bookmarks.map((b) => b.problemId) } });
};

const isAdmin = (req: any) => req.user.role === 'ADMIN';

export const submitCode = async (req: any, res: Response) => {
  const validationResult = submissionSchema.safeParse(req.body);
  if (!validationResult.success) {
    throw new AppError(validationResult.error.errors[0].message, 400);
  }
  const { problemId, code, language, sampleOnly, customInput, contestId } = validationResult.data;
  const userId = req.user.userId;

  // Check if problem exists
  const problem = await prisma.problem.findFirst({
    where: { id: problemId, ...visibleProblem(req.user) },
  });

  if (!problem) {
    throw new AppError('Problem not found', 404);
  }

  if (contestId) {
    await assertCanSubmitToContest(contestId, userId, problemId);
  } else if (!sampleOnly && !isAdmin(req)) {
    await assertNotInLiveContest(userId, problemId);
  }

  const totalTestCases =
    customInput !== undefined ? 1 : (await problemLoader.getTestCases(problem, sampleOnly)).length;
  if (totalTestCases === 0) {
    throw new AppError('This problem has no test cases yet, so it cannot be judged', 422);
  }

  // Create submission
  const submission = await prisma.submission.create({
    data: {
      userId,
      problemId,
      contestId,
      code,
      language,
      verdict: 'QUEUED',
      isSampleRun: sampleOnly,
      totalTestCases,
    },
  });

  // Add to judge queue
  try {
    await addSubmissionToQueue({
      submissionId: submission.id,
      code,
      language,
      sampleOnly,
      customInput,
    });
  } catch {
    await prisma.submission.delete({ where: { id: submission.id } });
    throw new AppError('The judge is unavailable right now. Please try again in a few minutes.', 503);
  }

  res.status(201).json({
    success: true,
    message: 'Code submitted successfully',
    data: {
      submissionId: submission.id,
      status: 'QUEUED',
    },
  });
};

export const getSubmission = async (req: any, res: Response) => {
  const { id } = req.params;

  const submission = await prisma.submission.findUnique({
    where: { id },
    include: {
      problem: {
        select: {
          id: true,
          title: true,
          slug: true,
        },
      },
      user: {
        select: {
          id: true,
          username: true,
        },
      },
    },
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  // Check if user owns the submission or is admin
  if (submission.userId !== req.user.userId && !isAdmin(req)) {
    throw new AppError('Unauthorized access', 403);
  }

  res.json({
    success: true,
    data: presentSubmission(submission, isAdmin(req)),
  });
};

export const getUserSubmissions = async (req: any, res: Response) => {
  const filters = submissionFilterSchema.safeParse(req.query);
  if (!filters.success) {
    throw new AppError('Invalid submission filter', 400);
  }
  const { page, limit, skip } = parsePagination(req.query, 20);

  const where = {
    ...filters.data,
    userId: req.user.userId,
    ...(req.query.includeRuns !== 'true' && { isSampleRun: false }),
  };

  const [submissions, total] = await Promise.all([
    prisma.submission.findMany({
      where,
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            slug: true,
            difficulty: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.submission.count({ where }),
  ]);

  res.json({
    success: true,
    data: {
      submissions: submissions.map((s) => presentSubmission(s, isAdmin(req))),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  });
};

export const getSubmissionStatus = async (req: any, res: Response) => {
  const { id } = req.params;

  const submission = await prisma.submission.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      verdict: true,
      isSampleRun: true,
      executionTime: true,
      memoryUsed: true,
      testCasesPassed: true,
      totalTestCases: true,
      errorMessage: true,
      compileOutput: true,
      score: true,
      testResults: true,
    },
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  const { userId, ...status } = submission;
  if (userId !== req.user.userId && !isAdmin(req)) {
    throw new AppError('Unauthorized access', 403);
  }

  res.json({
    success: true,
    data: presentSubmission(status, isAdmin(req)),
  });
};

export const getLeaderboard = async (req: Request, res: Response) => {
  const users = await prisma.user.findMany({
    where: {
      role: 'USER',
    },
    select: {
      id: true,
      username: true,
      rating: true,
      avatar: true,
    },
    orderBy: [{ rating: { sort: 'desc', nulls: 'last' } }, { createdAt: 'asc' }],
    take: parseLimit(req.query.limit, 50),
  });

  const solved = await prisma.submission.groupBy({
    by: ['userId', 'problemId'],
    where: {
      userId: { in: users.map((user) => user.id) },
      verdict: 'ACCEPTED',
      isSampleRun: false,
    },
  });
  const solvedCounts = new Map<string, number>();
  for (const { userId } of solved) {
    solvedCounts.set(userId, (solvedCounts.get(userId) ?? 0) + 1);
  }

  res.json({
    success: true,
    data: users.map((user) => ({
      // People with the same rating share a rank; people without one have no rank yet
      rank: user.rating === null ? null : users.findIndex((other) => other.rating === user.rating) + 1,
      ...user,
      problemsSolved: solvedCounts.get(user.id) ?? 0,
    })),
  });
};
