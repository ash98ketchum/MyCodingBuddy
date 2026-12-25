// backend/src/routes/auth.routes.ts
import { randomBytes } from 'crypto';
import { Router, Request, Response, NextFunction } from 'express';
import {
  register,
  login,
  forgotPassword,
  resetPassword,
  checkResetToken,
  verifyEmail,
  resendVerificationEmail,
  changePassword,
  getProfile,
  updateProfile,
  deleteAccount,
} from '@/controllers/auth.controller';
import passport, { isProviderEnabled, OAuthProvider } from '@/config/passport';
import { config } from '@/config';
import { frontendUrl } from '@/utils/frontend';
import { generateUserToken, isValidOAuthState, signOAuthState } from '@/utils/jwt';
import { authenticate } from '@/middleware/auth';
import { verificationEmailLimiter } from '@/middleware/rateLimiter';
import { validate } from '@/middleware/validate';
import { asyncHandler } from '@/middleware/asyncHandler';
import { z } from 'zod';

const router = Router();

const newPassword = z.string().min(8, 'Must be at least 8 characters').max(200, 'Is too long');

const usernameRule = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.-]{3,30}$/, 'Use 3 to 30 letters, numbers, dots, dashes or underscores');

const registerSchema = z.object({
  body: z.object({
    username: usernameRule,
    email: z.string().trim().email(),
    password: newPassword,
    fullName: z.string().trim().max(100, 'Is too long').optional(),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    password: z.string(),
  }),
});

const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
  }),
});

const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().min(1),
    password: newPassword,
  }),
});

const tokenSchema = z.object({
  body: z.object({ token: z.string().min(1) }),
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Is required'),
    newPassword,
  }),
});

const deleteAccountSchema = z.object({
  body: z.object({ password: z.string().optional(), username: z.string().optional() }),
});

const updateProfileSchema = z.object({
  body: z.object({
    username: usernameRule.optional(),
    showDetails: z.boolean().optional(),
    fullName: z.string().trim().max(100, 'Is too long').optional(),
    bio: z.string().trim().max(500, 'Is too long').optional(),
    country: z.string().trim().max(100, 'Is too long').optional(),
    organization: z.string().trim().max(150, 'Is too long').optional(),
    githubUrl: z.string().url().optional(),
    linkedinUrl: z.string().url().optional(),
    websiteUrl: z.string().url().optional(),
  }),
});

const oauthScopes = {
  google: ['profile', 'email'],
  github: ['user:email'],
};

const oauthCookie = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: 'lax' as const,
  path: '/api/auth',
};

const redirectWithError = (res: Response, error: string) =>
  res.redirect(frontendUrl(`/auth/callback#error=${encodeURIComponent(error)}`));

const startOAuth = (provider: OAuthProvider) => (req: Request, res: Response, next: NextFunction) => {
  if (!isProviderEnabled(provider)) return redirectWithError(res, 'not_configured');

  const state = randomBytes(16).toString('hex');
  res.cookie('oauth_state', signOAuthState(provider, state), { ...oauthCookie, maxAge: 10 * 60 * 1000 });
  passport.authenticate(provider, { scope: oauthScopes[provider], state, session: false })(req, res, next);
};

const finishOAuth = (provider: OAuthProvider) => (req: Request, res: Response, next: NextFunction) => {
  if (!isProviderEnabled(provider)) return redirectWithError(res, 'not_configured');

  const stateCookie = req.cookies?.oauth_state;
  res.clearCookie('oauth_state', oauthCookie);
  if (!isValidOAuthState(stateCookie, provider, req.query.state)) {
    return redirectWithError(res, 'invalid_state');
  }
  if (req.query.error) return redirectWithError(res, 'denied');

  passport.authenticate(provider, { session: false }, (err: any, user: any, info: any) => {
    if (err) {
      console.error(`OAuth login with ${provider} failed:`, err.message);
      // passport-github2 reports an account without a visible email this way
      return redirectWithError(res, err.message === 'Failed to fetch user emails' ? 'no_email' : 'failed');
    }
    if (!user) return redirectWithError(res, info?.message || 'failed');

    // A fragment is never sent to a server, so the token stays out of access logs
    res.redirect(frontendUrl(`/auth/callback#token=${generateUserToken(user)}`));
  })(req, res, next);
};

router.post('/register', validate(registerSchema), asyncHandler(register));
router.post('/login', validate(loginSchema), asyncHandler(login));
router.post('/forgot-password', validate(forgotPasswordSchema), asyncHandler(forgotPassword));
router.post('/reset-password', validate(resetPasswordSchema), asyncHandler(resetPassword));
router.post('/reset-password/check', validate(tokenSchema), asyncHandler(checkResetToken));
router.post('/verify-email', authenticate, validate(tokenSchema), asyncHandler(verifyEmail));
router.post('/verify-email/resend', authenticate, verificationEmailLimiter, asyncHandler(resendVerificationEmail));
router.post('/change-password', authenticate, validate(changePasswordSchema), asyncHandler(changePassword));
router.get('/profile', authenticate, asyncHandler(getProfile));
router.put('/profile', authenticate, validate(updateProfileSchema), asyncHandler(updateProfile));
router.post('/delete-account', authenticate, validate(deleteAccountSchema), asyncHandler(deleteAccount));

// OAuth Routes
router.get('/providers', (_req, res) => {
  res.json({ success: true, data: { google: isProviderEnabled('google'), github: isProviderEnabled('github') } });
});
router.get('/google', startOAuth('google'));
router.get('/google/callback', finishOAuth('google'));
router.get('/github', startOAuth('github'));
router.get('/github/callback', finishOAuth('github'));

export default router;
