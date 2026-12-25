// backend/src/controllers/auth.controller.ts
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '@/config/database';
import { getSolvedStats } from '@/services/userStats.service';
import { currentStreak } from '@/workers/userProgress';
import { hashPassword, comparePassword } from '@/utils/password';
import {
  decodeToken,
  generateEmailToken,
  generateResetToken,
  generateUserToken,
  isValidResetToken,
  readEmailToken,
} from '@/utils/jwt';
import { findUserByEmail, normalizeEmail } from '@/utils/email';
import { isUsernameTaken } from '@/utils/username';
import { frontendUrl } from '@/utils/frontend';
import { EmailService, escapeHtml } from '@/services/email.service';
import { emailVerificationFields, needsEmailVerification } from '@/services/emailVerification.service';
import { AppError } from '@/middleware/error';

const sendVerificationEmail = (user: { id: string; username: string; email: string }) => {
  const link = frontendUrl(`/verify-email#token=${generateEmailToken(user)}`);
  return EmailService.sendEmail(
    user.email,
    'Confirm your CodingBuddy email address',
    `<p>Hi ${escapeHtml(user.username)},</p>
<p>Welcome to CodingBuddy. Please confirm that this is your email address.</p>
<p><a href="${link}">Confirm my email address</a></p>
<p>This link expires in 24 hours. If you didn't create this account, you can ignore this email.</p>`
  );
};

export const register = async (req: Request, res: Response) => {
  try {
    const { password, fullName } = req.body;
    const username = req.body.username.trim();
    const email = normalizeEmail(req.body.email);

    // Check if user exists
    if (await findUserByEmail(email)) {
      throw new AppError('An account with this email already exists', 400, 'email');
    }
    if (await isUsernameTaken(username)) {
      throw new AppError('This username is already taken', 400, 'username');
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user
    const user = await prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        fullName,
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        role: true,
        rating: true,
        createdAt: true,
      },
    });

    // Not awaited: a slow mail server must not hold up the sign-up, and the link can be sent again
    if (EmailService.isConfigured()) void sendVerificationEmail(user);

    // Generate token
    const token = generateUserToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: { ...user, needsEmailVerification: EmailService.isConfigured() },
        token,
      },
    });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      throw new AppError('User with this email or username already exists', 400);
    }
    throw error;
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await findUserByEmail(email);

    // Accounts created through Google or GitHub have no password
    if (!user?.password) {
      throw new AppError('Invalid email or password', 401);
    }

    // Check password
    const isValidPassword = await comparePassword(password, user.password);

    if (!isValidPassword) {
      throw new AppError('Invalid email or password', 401);
    }

    // Generate token
    const token = generateUserToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          rating: user.rating,
          isPremium: user.isPremium,
          needsEmailVerification: needsEmailVerification(user),
        },
        token,
      },
    });
  } catch (error) {
    throw error;
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  if (!EmailService.isConfigured()) {
    throw new AppError('Password reset is unavailable right now. Please try again later.', 503);
  }

  // Not awaited, so neither the response nor its timing reveals whether the account exists
  sendResetEmail(req.body.email).catch((error) =>
    console.error('Failed to send password reset email:', error)
  );

  res.json({
    success: true,
    message: 'If an account exists for this email, a password reset link is on its way.',
  });
};

const sendResetEmail = async (email: string) => {
  const user = await findUserByEmail(email);
  if (!user) return;

  const link = frontendUrl(`/reset-password#token=${generateResetToken(user)}`);
  await EmailService.sendEmail(
    user.email,
    'Reset your CodingBuddy password',
    `<p>We received a request to reset your CodingBuddy password.</p>
<p><a href="${link}">Choose a new password</a></p>
<p>This link works once and expires in 30 minutes. If you didn't ask for it, you can ignore this email.</p>`
  );
};

const findResetUser = async (token: string) => {
  const userId = decodeToken(token)?.userId;
  const user = typeof userId === 'string' ? await prisma.user.findUnique({ where: { id: userId } }) : null;
  if (!user || !isValidResetToken(token, user)) {
    throw new AppError('This reset link is invalid or has expired', 400);
  }
  return user;
};

export const checkResetToken = async (req: Request, res: Response) => {
  await findResetUser(req.body.token);
  res.json({ success: true });
};

export const resetPassword = async (req: Request, res: Response) => {
  const { token, password } = req.body;
  const user = await findResetUser(token);

  // Matching on the old hash means only one of two simultaneous requests succeeds
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, password: user.password },
    data: { password: await hashPassword(password), isVerified: true },
  });
  if (count === 0) throw new AppError('This reset link is invalid or has expired', 400);

  res.json({
    success: true,
    message: 'Password updated. You can now sign in.',
  });
};

// The link only works for the signed-in owner of the account. Otherwise someone could sign up
// with another person's address and have that person confirm it with one click.
export const verifyEmail = async (req: any, res: Response) => {
  const claim = readEmailToken(req.body.token);
  if (!claim) throw new AppError('This link is invalid or has expired', 400);
  if (claim.userId !== req.user.userId) {
    throw new AppError('This link belongs to a different account. Sign in to that account and open it again.', 403);
  }

  const { count } = await prisma.user.updateMany({
    where: { id: claim.userId, email: claim.email },
    data: { isVerified: true },
  });
  if (count === 0) throw new AppError('This link is invalid or has expired', 400);

  res.json({ success: true, message: 'Email address confirmed' });
};

export const resendVerificationEmail = async (req: any, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) throw new AppError('User not found', 404);

  if (!user.isVerified && !(await sendVerificationEmail(user))) {
    throw new AppError('We could not send the email right now. Please try again later.', 503);
  }
  res.json({ success: true, data: { alreadyVerified: user.isVerified } });
};

export const changePassword = async (req: any, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) throw new AppError('User not found', 404);
  if (!user.password) {
    throw new AppError('You sign in with Google or GitHub. Use "Forgot password" to create a password.', 400);
  }
  if (!(await comparePassword(currentPassword, user.password))) {
    throw new AppError('Your current password is not correct', 400, 'currentPassword');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { password: await hashPassword(newPassword) },
  });
  res.json({ success: true, message: 'Password changed' });
};

export const getProfile = async (req: any, res: Response) => {
  try {
    const [user, solvedStats] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.user.userId },
        select: {
          id: true,
          username: true,
          email: true,
          fullName: true,
          planType: true,
          rating: true,
          streak: true,
          lastSolvedAt: true,
          showDetails: true,
          password: true,
          avatar: true,
          bio: true,
          country: true,
          organization: true,
          isPremium: true,
          ...emailVerificationFields,
          createdAt: true,
        },
      }),
      getSolvedStats(req.user.userId),
    ]);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const { isVerified, googleId, githubId, password, lastSolvedAt, ...profile } = user;
    res.json({
      success: true,
      data: {
        ...profile,
        streak: currentStreak(user.streak, lastSolvedAt),
        hasPassword: Boolean(password),
        needsEmailVerification: needsEmailVerification(user),
        solvedStats
      },
    });
  } catch (error) {
    throw error;
  }
};

/**
 * Deletes the account and everything that belongs to it: submissions, contest results and posts,
 * including the replies other people left on them.
 */
export const deleteAccount = async (req: any, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
  if (!user) throw new AppError('User not found', 404);
  if (user.role === 'ADMIN') throw new AppError('Administrator accounts cannot be deleted here', 403);

  // Google and GitHub accounts have no password, so they type their username instead
  if (user.password) {
    if (!(await comparePassword(req.body.password ?? '', user.password))) {
      throw new AppError('Your password is not correct', 400, 'password');
    }
  } else if (req.body.username !== user.username) {
    throw new AppError('Type your username exactly as shown', 400, 'username');
  }

  const own = { userId: user.id };
  await prisma.$transaction(async (tx) => {
    // The vote totals are stored on the posts, so take this user's votes back first
    for (const table of ['Discussion', 'Comment'] as const) {
      const column = Prisma.raw(`"${table.toLowerCase()}Id"`);
      await tx.$executeRaw`
        UPDATE ${Prisma.raw(`"${table}"`)} AS post
        SET upvotes = post.upvotes - (vote.value > 0)::int, downvotes = post.downvotes - (vote.value < 0)::int
        FROM "Vote" AS vote WHERE vote.${column} = post.id AND vote."userId" = ${user.id}`;
    }
    // The problems' counters must keep matching the submissions that are left
    const counts = await tx.submission.groupBy({
      by: ['problemId', 'verdict'],
      where: { ...own, isSampleRun: false, verdict: { notIn: ['QUEUED', 'PENDING'] } },
      _count: true,
    });
    for (const { problemId, verdict, _count } of counts) {
      await tx.problem.update({
        where: { id: problemId },
        data: {
          submissionCount: { decrement: _count },
          ...(verdict === 'ACCEPTED' && { acceptedCount: { decrement: _count } }),
        },
      });
    }
    await tx.user.delete({ where: { id: user.id } });
  });

  res.json({ success: true, message: 'Your account has been deleted' });
};

export const updateProfile = async (req: any, res: Response) => {
  try {
    const userId = req.user.userId;
    const { fullName, bio, country, organization, githubUrl, linkedinUrl, websiteUrl, showDetails, username } = req.body;

    if (username && (await isUsernameTaken(username, userId))) {
      throw new AppError('This username is already taken', 400, 'username');
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        fullName,
        bio,
        country,
        organization,
        githubUrl,
        linkedinUrl,
        websiteUrl,
        showDetails,
        username,
      },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        bio: true,
        country: true,
        organization: true,
        githubUrl: true,
        linkedinUrl: true,
        websiteUrl: true,
        showDetails: true,
      },
    });

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: user,
    });
  } catch (error) {
    throw error;
  }
};
