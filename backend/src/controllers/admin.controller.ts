// backend/src/controllers/admin.controller.ts
import { Request, Response } from 'express';
import prisma from '@/config/database';
import { hashPassword } from '@/utils/password';
import redis from '@/config/redis';
import { config } from '@/config';
import { AppError } from '@/middleware/error';
import { parsePagination } from '@/middleware/pagination';
import { PlanType, Role, Verdict } from '@prisma/client';
import { z } from 'zod';

const REAL_SUBMISSIONS = { isSampleRun: false };

const parse = <T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const { path, message } = result.error.errors[0];
    throw new AppError(path.length ? `${path.join('.')}: ${message}` : message, 400);
  }
  return result.data;
};

const userFilterSchema = z.object({
  search: z.string().optional(),
  role: z.nativeEnum(Role).optional(),
});

const submissionFilterSchema = z.object({
  verdict: z.nativeEnum(Verdict).optional(),
  userId: z.string().optional(),
  problemId: z.string().optional(),
});

const updateUserSchema = z.object({
  role: z.nativeEnum(Role).optional(),
  planType: z.nativeEnum(PlanType).optional(),
  isPremium: z.boolean().optional(),
  rating: z.number().int().min(0).max(5000).nullable().optional(),
});

const createAdminSchema = z.object({
  username: z.string().trim().min(3).max(30),
  email: z.string().trim().email(),
  password: z.string().min(8),
  fullName: z.string().trim().optional(),
});

const updateSubscriptionSchema = z.object({
  subscriptionPlan: z.nativeEnum(PlanType).optional(),
  subscriptionEnd: z.union([z.literal(''), z.null(), z.coerce.date()]).optional(),
  isActive: z.boolean().optional(),
});

export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const [
      totalUsers,
      totalProblems,
      totalSubmissions,
      totalContests,
      premiumUsers,
      totalColleges,
      recentSubmissions,
      recentColleges,
      recentUsers,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.problem.count(),
      prisma.submission.count({ where: REAL_SUBMISSIONS }),
      prisma.contest.count(),
      prisma.user.count({ where: { isPremium: true } }),
      prisma.college.count(),
      prisma.submission.findMany({
        where: REAL_SUBMISSIONS,
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { username: true },
          },
          problem: {
            select: { title: true },
          },
        },
      }),
      prisma.college.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, domain: true, subscriptionPlan: true, isActive: true, createdAt: true },
      }),
      prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { id: true, username: true, email: true, planType: true, createdAt: true },
      }),
    ]);

    // Get submission stats by verdict
    const submissionsByVerdict = await prisma.submission.groupBy({
      by: ['verdict'],
      where: REAL_SUBMISSIONS,
      _count: {
        id: true,
      },
    });

    // Get revenue (if payments exist)
    const revenue = await prisma.payment.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        status: 'completed',
      },
    });

    res.json({
      success: true,
      data: {
        stats: {
          totalUsers,
          totalProblems,
          totalSubmissions,
          totalContests,
          premiumUsers,
          totalColleges,
          revenue: revenue._sum.amount || 0,
        },
        submissionsByVerdict,
        recentSubmissions,
        recentColleges,
        recentUsers,
      },
    });
  } catch (error) {
    throw error;
  }
};

export const getAllUsers = async (req: Request, res: Response) => {
  try {
    const { search, role } = parse(userFilterSchema, req.query);
    const { page, limit, skip } = parsePagination(req.query, 50);

    const where: any = {};

    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (role) {
      where.role = role;
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          role: true,
          planType: true,
          rating: true,
          isPremium: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        users,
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

export const updateUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { role, planType, isPremium, rating } = parse(updateUserSchema, req.body);

    const user = await prisma.user.update({
      where: { id: id as string },
      data: {
        ...(role && { role }),
        ...(planType && { planType }),
        ...(isPremium !== undefined && { isPremium }),
        ...(rating !== undefined && { rating }),
      },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        planType: true,
        isPremium: true,
        rating: true,
      },
    });

    res.json({
      success: true,
      message: 'User updated successfully',
      data: user,
    });
  } catch (error) {
    throw error;
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    await prisma.user.delete({
      where: { id: id as string },
    });

    res.json({
      success: true,
      message: 'User deleted successfully',
    });
  } catch (error) {
    throw error;
  }
};

export const getAllSubmissions = async (req: Request, res: Response) => {
  try {
    const { verdict, userId, problemId } = parse(submissionFilterSchema, req.query);
    const { page, limit, skip } = parsePagination(req.query, 50);

    const where: any = req.query.includeRuns === 'true' ? {} : { ...REAL_SUBMISSIONS };

    if (verdict) {
      where.verdict = verdict;
    }

    if (userId) {
      where.userId = userId;
    }

    if (problemId) {
      where.problemId = problemId;
    }

    const [submissions, total] = await Promise.all([
      prisma.submission.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              username: true,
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
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.submission.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        submissions,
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

export const createAdminUser = async (req: Request, res: Response) => {
  try {
    const { username, email, password, fullName } = parse(createAdminSchema, req.body);

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
    });

    if (existingUser) {
      throw new AppError('User already exists', 400);
    }

    const hashedPassword = await hashPassword(password);

    const admin = await prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        fullName,
        role: 'ADMIN',
      },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Admin user created successfully',
      data: admin,
    });
  } catch (error) {
    throw error;
  }
};

const getRedisHealth = async () => {
  if (config.redis.disabled) return 'disabled';
  let timer: NodeJS.Timeout;
  try {
    await Promise.race([
      redis.ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis ping timed out')), 2000);
      }),
    ]);
    return 'healthy';
  } catch {
    return 'unhealthy';
  } finally {
    clearTimeout(timer!);
  }
};

export const getSystemHealth = async (req: Request, res: Response) => {
  try {
    // Test database connection
    await prisma.$queryRaw`SELECT 1`;

    // Get queue stats
    const queueStats = await prisma.submission.count({
      where: {
        verdict: { in: ['QUEUED', 'PENDING'] },
      },
    });

    res.json({
      success: true,
      data: {
        database: 'healthy',
        redis: await getRedisHealth(),
        pendingSubmissions: queueStats,
        uptime: process.uptime(),
        timestamp: new Date(),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'System unhealthy',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getAllSubscriptions = async (req: Request, res: Response) => {
  try {
    const colleges = await prisma.college.findMany({
      select: {
        id: true,
        name: true,
        domain: true,
        subscriptionPlan: true,
        subscriptionEnd: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: colleges });
  } catch (error) {
    throw error;
  }
};

export const updateSubscription = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { subscriptionPlan, subscriptionEnd, isActive } = parse(updateSubscriptionSchema, req.body);

    const college = await prisma.college.update({
      where: { id: id as string },
      data: {
        ...(subscriptionPlan && { subscriptionPlan }),
        ...(subscriptionEnd !== undefined && { subscriptionEnd: subscriptionEnd || null }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    res.json({ success: true, data: college });
  } catch (error) {
    throw error;
  }
};
