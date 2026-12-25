// backend/src/controllers/problem.controller.ts
import { Request, Response } from 'express';
import { Difficulty, Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/config/database';
import { AppError } from '@/middleware/error';
import { parsePagination } from '@/middleware/pagination';
import { AuthRequest } from '@/middleware/auth';
import { findLiveContest } from '@/services/contest.service';
import { problemLoader } from '@/services/problemLoader.service';
import { publicProblem, visibleProblem } from '@/services/problemVisibility.service';

const text = (field: string) => z.string({ required_error: `${field} is required` }).trim().min(1, `${field} is required`);
const optionalText = z.string().nullish();

const problemSchema = z.object({
  title: text('Title').pipe(z.string().max(200)),
  description: text('Description'),
  difficulty: z.nativeEnum(Difficulty),
  rating: z.number().int().min(0).max(5000).optional(),
  tags: z.array(z.string().trim().min(1)).max(30).default([]),
  sampleInput: z.string().default(''),
  sampleOutput: z.string().default(''),
  explanation: optionalText,
  constraints: optionalText,
  timeLimit: z.number().int().min(100).max(15000).optional(),
  memoryLimit: z.number().int().min(16).max(512).optional(),
  isFree: z.boolean().optional(),
  isPremium: z.boolean().optional(),
  isHidden: z.boolean().optional(),
});

const testCasesSchema = z
  .array(
    z.object({
      input: z.string(),
      expectedOutput: z.string(),
      isHidden: z.boolean().default(false),
      isSample: z.boolean().default(false),
      points: z.number().int().min(0).default(10),
    })
  )
  .max(500);

const createProblemSchema = problemSchema.extend({ testCases: testCasesSchema.default([]) });
const updateProblemSchema = problemSchema.partial().extend({ testCases: testCasesSchema.optional() });

const parseBody = <T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> => {
  const result = schema.safeParse(body);
  if (!result.success) {
    const { path, message } = result.error.errors[0];
    throw new AppError(path.length ? `${path.join('.')}: ${message}` : message, 400);
  }
  return result.data;
};

const problemFilterSchema = z.object({
  difficulty: z.nativeEnum(Difficulty).optional(),
  tags: z.string().optional(),
  search: z.string().max(200).optional(),
  // Only administrators get to see hidden problems
  visibility: z.enum(['public', 'hidden', 'all']).default('public'),
});

export const getProblems = async (req: AuthRequest, res: Response) => {
  try {
    const { difficulty, tags, search, visibility } = parseBody(problemFilterSchema, req.query);
    const { page, limit, skip } = parsePagination(req.query, 20);

    const where: any = {};

    if (req.user?.role !== 'ADMIN' || visibility === 'public') {
      where.AND = publicProblem();
    } else if (visibility === 'hidden') {
      where.NOT = publicProblem();
    }

    if (difficulty) {
      where.difficulty = difficulty;
    }

    if (tags) {
      const tagArray = tags.split(',');
      where.tags = {
        hasSome: tagArray,
      };
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [problems, total] = await Promise.all([
      prisma.problem.findMany({
        where,
        select: {
          id: true,
          title: true,
          slug: true,
          difficulty: true,
          rating: true,
          tags: true,
          acceptedCount: true,
          submissionCount: true,
          isFree: true,
          isPremium: true,
          createdAt: true,
          publicAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.problem.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        problems: problems.map(({ publicAt, ...problem }) => ({ ...problem, isHidden: publicAt === null })),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    throw error;
  }
};

export const setBookmark = async (req: AuthRequest, res: Response) => {
  const key = { userId: req.user!.userId, problemId: req.params.id as string };
  if (!(await prisma.problem.count({ where: { id: key.problemId, ...visibleProblem(req.user) } }))) {
    throw new AppError('Problem not found', 404);
  }
  await prisma.bookmark.upsert({ where: { userId_problemId: key }, create: key, update: {} });
  res.json({ success: true });
};

export const removeBookmark = async (req: AuthRequest, res: Response) => {
  await prisma.bookmark.deleteMany({ where: { userId: req.user!.userId, problemId: req.params.id as string } });
  res.json({ success: true });
};

/** The explained solution. It stays closed while the problem is part of a running contest. */
export const getEditorial = async (req: AuthRequest, res: Response) => {
  const slug = req.params.slug as string;
  const problem = await prisma.problem.findFirst({ where: { slug, ...visibleProblem(req.user) }, select: { id: true } });
  const editorial = problem && problemLoader.getProblemMeta(slug)?.editorial;
  if (!editorial) throw new AppError('There is no solution for this problem yet', 404);
  const { userId } = req.user!;
  if (await findLiveContest(problem.id, userId)) {
    throw new AppError('The solution opens when the contest is over', 403);
  }
  await prisma.solutionView.createMany({ data: [{ userId, problemId: problem.id }], skipDuplicates: true });
  res.json({ success: true, data: { editorial } });
};

export const getProblem = async (req: AuthRequest, res: Response) => {
  try {
    const { slug } = req.params;

    const problem = await prisma.problem.findFirst({
      where: { slug: slug as string, ...visibleProblem(req.user) },
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });

    if (!problem) {
      throw new AppError('Problem not found', 404);
    }

    // Connect with File-based System
    const problemSlug = slug as string;
    const fileMeta = problemLoader.getProblemMeta(problemSlug);
    const [sampleCases, liveContest] = await Promise.all([
      problemLoader.getTestCases(problem, true),
      findLiveContest(problem.id, req.user?.userId),
    ]);

    if (fileMeta) {
      problem.title = fileMeta.title;
      problem.description = fileMeta.description;
      problem.constraints = fileMeta.constraints;
    }

    // Merge sample test cases
    const mergedData = {
      ...problem,
      liveContest,
      hints: liveContest ? [] : fileMeta?.hints ?? [],
      hasEditorial: !liveContest && Boolean(fileMeta?.editorial),
      testCases: sampleCases.map((tc, idx) => ({
        id: `sample-${idx}`,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isSample: true,
      })),
    };

    res.json({
      success: true,
      data: mergedData,
    });
  } catch (error) {
    throw error;
  }
};

export const createProblem = async (req: any, res: Response) => {
  try {
    const {
      title,
      description,
      difficulty,
      tags,
      sampleInput,
      sampleOutput,
      explanation,
      constraints,
      rating,
      timeLimit,
      memoryLimit,
      isFree,
      isPremium,
      isHidden,
      testCases,
    } = parseBody(createProblemSchema, req.body);

    // Generate slug from title
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!slug) {
      throw new AppError('Title must contain letters or numbers', 400);
    }

    // Check if slug exists
    const existingProblem = await prisma.problem.findUnique({
      where: { slug },
    });

    if (existingProblem) {
      throw new AppError('Problem with this title already exists', 400);
    }

    const problem = await prisma.problem.create({
      data: {
        title,
        slug,
        description,
        difficulty,
        tags,
        sampleInput,
        sampleOutput,
        explanation,
        constraints,
        rating,
        timeLimit,
        memoryLimit,
        isFree,
        isPremium,
        publicAt: isHidden ? null : new Date(),
        createdById: req.user.userId,
        testCases: {
          create: testCases.map((tc) => ({
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            isHidden: tc.isHidden,
            isSample: tc.isSample,
            points: tc.points,
          })),
        },
      },
      include: {
        testCases: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Problem created successfully',
      data: problem,
    });
  } catch (error) {
    throw error;
  }
};

export const updateProblem = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const { testCases, isHidden, ...updateData } = parseBody(updateProblemSchema, req.body);

    // People may already have read or solved a public problem
    if (isHidden && (await prisma.problem.count({ where: { id, ...publicProblem() } }))) {
      throw new AppError('This problem is already public, so it cannot be hidden', 409);
    }
    if (isHidden === false) {
      await prisma.problem.updateMany({ where: { id, publicAt: null }, data: { publicAt: new Date() } });
    }

    const problem = await prisma.problem.update({
      where: { id },
      data: {
        ...updateData,
        ...(testCases && {
          testCases: { deleteMany: {}, create: testCases as Prisma.TestCaseCreateWithoutProblemInput[] },
        }),
      },
    });

    res.json({
      success: true,
      message: 'Problem updated successfully',
      data: problem,
    });
  } catch (error) {
    throw error;
  }
};

export const deleteProblem = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await prisma.problem.delete({
      where: { id: id as string },
    });

    res.json({
      success: true,
      message: 'Problem deleted successfully',
    });
  } catch (error) {
    throw error;
  }
};

export const getProblemStats = async (req: Request, res: Response) => {
  try {
    const stats = await prisma.problem.groupBy({
      by: ['difficulty'],
      where: publicProblem(),
      _count: {
        id: true,
      },
    });

    const total = await prisma.problem.count({ where: publicProblem() });

    res.json({
      success: true,
      data: {
        total,
        byDifficulty: stats,
      },
    });
  } catch (error) {
    throw error;
  }
};

export const getGlobalStats = async (req: Request, res: Response) => {
  try {
    const [
      totalProblems,
      totalUsers,
      submissions,
      totalContests
    ] = await Promise.all([
      prisma.problem.count({ where: publicProblem() }),
      prisma.user.count({ where: { role: 'USER' } }), // Only count regular users
      // The same counters the problem pages show, so the numbers add up
      prisma.problem.aggregate({ _sum: { submissionCount: true } }),
      prisma.contest.count()
    ]);

    res.json({
      success: true,
      data: {
        totalProblems,
        totalUsers,
        totalSubmissions: submissions._sum.submissionCount ?? 0,
        totalContests
      }
    });
  } catch (error) {
    throw error;
  }
};
