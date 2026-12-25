import { Difficulty, Language, Verdict } from '@prisma/client';
import prisma from '../config/database';
import { escapeHtml } from './email.service';
import { frontendUrl } from '../utils/frontend';
import { JUDGE_FAILURE_MESSAGE } from '../workers/testResults';

export interface StudentSubmission {
    problemId: string;
    code: string;
    language: Language;
    verdict: Verdict;
    executionTime: number | null;
    createdAt: Date;
}

const normalizeEmail = (email: string) => email.toLowerCase().trim();

/**
 * Judged, non-sample submissions (newest first) of the platform accounts whose
 * email matches a student, keyed by lower-case email.
 */
export async function getSubmissionsByEmail(
    emails: string[],
    options: { problemIds?: string[]; before?: Date } = {}
): Promise<Map<string, StudentSubmission[]>> {
    const users = await prisma.user.findMany({
        where: { email: { in: emails, mode: 'insensitive' } },
        select: { id: true, email: true },
    });
    const byUserId = new Map(users.map((user) => [user.id, [] as StudentSubmission[]]));

    const submissions = await prisma.submission.findMany({
        where: {
            userId: { in: users.map((user) => user.id) },
            isSampleRun: false,
            OR: [{ errorMessage: null }, { errorMessage: { not: JUDGE_FAILURE_MESSAGE } }],
            verdict: { notIn: ['QUEUED', 'PENDING'] },
            ...(options.problemIds && { problemId: { in: options.problemIds } }),
            ...(options.before && { createdAt: { lt: options.before } }),
        },
        select: {
            userId: true,
            problemId: true,
            code: Boolean(options.problemIds),
            language: true,
            verdict: true,
            executionTime: true,
            createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
    });

    submissions.forEach(({ userId, ...submission }) => byUserId.get(userId)!.push(submission as StudentSubmission));

    return new Map(users.map((user) => [normalizeEmail(user.email), byUserId.get(user.id)!]));
}

export const submissionsFor = (byEmail: Map<string, StudentSubmission[]>, email: string): StudentSubmission[] =>
    byEmail.get(normalizeEmail(email)) || [];

export const solvedProblemIds = (submissions: StudentSubmission[]): Set<string> =>
    new Set(submissions.filter((s) => s.verdict === 'ACCEPTED').map((s) => s.problemId));

interface AssignmentEmailProblem {
    title: string;
    slug: string;
    difficulty: Difficulty;
    description: string;
}

export function buildAssignmentEmail(studentName: string, problem: AssignmentEmailProblem) {
    const date = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const preview = problem.description.length > 150 ? `${problem.description.substring(0, 150)}...` : problem.description;

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; margin: 0; padding: 0; }
        .container { max-width: 600px; margin: 20px auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 4px 8px rgba(0,0,0,0.1); overflow: hidden; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: #ffffff; padding: 30px; text-align: center; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 600; }
        .content { padding: 30px; color: #333333; line-height: 1.6; }
        .problem-card { background-color: #f8f9fa; border-left: 5px solid #764ba2; padding: 20px; margin: 20px 0; border-radius: 4px; }
        .problem-title { font-size: 20px; font-weight: bold; color: #2d3748; margin-bottom: 10px; }
        .problem-meta { font-size: 14px; color: #718096; margin-bottom: 15px; }
        .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; color: white; }
        .badge-easy { background-color: #48bb78; }
        .badge-medium { background-color: #ecc94b; color: #744210; }
        .badge-hard { background-color: #f56565; }
        .btn { display: inline-block; background-color: #764ba2; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 5px; font-weight: bold; text-align: center; margin-top: 20px; }
        .footer { background-color: #edf2f7; padding: 20px; text-align: center; font-size: 12px; color: #718096; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>MyCodingBuddy College Program</h1>
        </div>
        <div class="content">
          <p>Hello ${escapeHtml(studentName)},</p>
          <p>Here is your daily coding assignment.</p>
          <div class="problem-card">
            <div class="problem-title">${escapeHtml(problem.title)}</div>
            <div class="problem-meta">
              <span class="badge badge-${problem.difficulty.toLowerCase()}">${problem.difficulty}</span>
              <span> &bull; Assigned: ${date}</span>
            </div>
            <p>${escapeHtml(preview)}</p>
          </div>
          <div style="text-align: center;">
            <a href="${escapeHtml(frontendUrl(`/problems/${encodeURIComponent(problem.slug)}`))}" class="btn">Solve Problem</a>
          </div>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} MyCodingBuddy. All rights reserved.<br>
          Keep coding, keep growing!
        </div>
      </div>
    </body>
    </html>
    `;

    return { subject: `Your Daily Coding Challenge: ${problem.title}`, html };
}
