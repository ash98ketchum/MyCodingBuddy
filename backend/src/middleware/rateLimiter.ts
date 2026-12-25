// backend/src/middleware/rateLimiter.ts
import rateLimit from 'express-rate-limit';
import type { Options } from 'express-rate-limit';
import type { Request } from 'express';
import { verifyToken } from '@/utils/jwt';

/** Signed-in users get their own quota, so people sharing a network don't block each other */
const userOrIp = (req: Request): string => {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
        try {
            return `user:${verifyToken(header.substring(7)).userId}`;
        } catch {
            // An invalid token must not buy a fresh quota
        }
    }
    return `ip:${req.ip}`;
};

const makeRateLimiter = (
    windowMs: number,
    max: number,
    message: string,
    skip?: (req: Request) => boolean,
    options: Partial<Options> = {}
) =>
    rateLimit({
        windowMs,
        max,
        message: { success: false, message },
        keyGenerator: userOrIp,
        standardHeaders: true,
        legacyHeaders: false,
        validate: { xForwardedForHeader: false },
        skip: (req) => {
            if (req.method === 'OPTIONS') return true;
            if (skip?.(req)) return true;
            return false;
        },
        ...options,
    });

/**
 * Strict limiter for auth attempts: 20 per IP / 15 min.
 * Successful logins and email confirmations don't count, so a classroom can sign in from one network.
 */
export const authLimiter = makeRateLimiter(
    15 * 60 * 1000,
    20,
    'Too many auth attempts. Please try again in 15 minutes.',
    (req) => req.method === 'GET',
    {
        keyGenerator: (req) => `ip:${req.ip}`,
        skipSuccessfulRequests: true,
        requestWasSuccessful: (req, res) => ['/login', '/verify-email', '/verify-email/resend'].includes(req.path) && res.statusCode < 400,
    }
);

/**
 * Submission limiter: 60 req / 15 min for POST.
 * Reads are skipped here and use publicLimiter in the submission routes.
 */
export const submissionLimiter = makeRateLimiter(
    15 * 60 * 1000,
    60,
    'Submission rate limit reached. Please wait before submitting again.',
    (req) => req.method === 'GET'
);

/** Relaxed limiter for public read routes: 500 req / 15 min */
export const publicLimiter = makeRateLimiter(
    15 * 60 * 1000,
    500,
    'Too many requests. Please slow down.'
);

/** Strict limiter for the public support form: 10 req / 15 min */
export const supportLimiter = makeRateLimiter(
    15 * 60 * 1000,
    10,
    'Too many support requests. Please try again in 15 minutes.'
);

/** Verification emails: 3 per account / 15 min, so nobody can flood an inbox */
export const verificationEmailLimiter = makeRateLimiter(
    15 * 60 * 1000,
    3,
    'We already sent you a few emails. Check your spam folder, or try again in 15 minutes.'
);

/** Default fallback limiter: 200 req / 15 min */
export const defaultLimiter = makeRateLimiter(
    15 * 60 * 1000,
    200,
    'Too many requests, please try again later.'
);
