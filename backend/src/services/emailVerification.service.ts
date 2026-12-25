import type { User } from '@prisma/client';
import { EmailService } from '@/services/email.service';

export const emailVerificationFields = { isVerified: true, googleId: true, githubId: true, role: true } as const;

/**
 * Whether the user still has to confirm their address. Google and GitHub accounts
 * were created before the isVerified flag was set, and admins are created by hand.
 * Without a mail server nobody could confirm, so nobody is asked to.
 */
export const needsEmailVerification = (user: Pick<User, keyof typeof emailVerificationFields>) =>
  EmailService.isConfigured() && !user.isVerified && !user.googleId && !user.githubId && user.role !== 'ADMIN';
