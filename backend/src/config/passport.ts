// backend/src/config/passport.ts
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy } from 'passport-github2';
import prisma from '@/config/database';
import { findUserByEmail, normalizeEmail } from '@/utils/email';
import { isUsernameTaken } from '@/utils/username';

export type OAuthProvider = 'google' | 'github';

const credentials = {
  google: { clientID: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET },
  github: { clientID: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET },
};

export const isProviderEnabled = (provider: OAuthProvider) =>
  Boolean(credentials[provider].clientID && credentials[provider].clientSecret);

const generateUsername = async (emailName: string) => {
  const baseUsername = emailName.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 24).padEnd(3, '0');
  let username = baseUsername;
  let counter = 1;

  while (true) {
    if (!(await isUsernameTaken(username))) return username;
    username = `${baseUsername}${counter}`;
    counter++;
  }
};

interface OAuthProfile {
  provider: OAuthProvider;
  id: string;
  emails: { value: string; verified?: boolean; primary?: boolean }[];
  fullName?: string;
  avatar?: string;
}

// Resolves to a user, or to the error code shown by the frontend
export const findOrCreateOAuthUser = async (profile: OAuthProfile) => {
  const isGoogle = profile.provider === 'google';

  const linkedUser = await prisma.user.findUnique({
    where: isGoogle ? { googleId: profile.id } : { githubId: profile.id },
    include: { collegeAdmin: true },
  });
  if (linkedUser) return { user: linkedUser };

  if (profile.emails.length === 0) return { error: 'no_email' };

  const verified = profile.emails.filter((email) => email.verified === true);
  const verifiedEmail = verified.find((email) => email.primary) ?? verified[0];
  if (!verifiedEmail) return { error: 'email_not_verified' };

  const email = normalizeEmail(verifiedEmail.value);
  const providerId = isGoogle ? { googleId: profile.id } : { githubId: profile.id };
  const existingUser = await findUserByEmail(email);

  if (existingUser) {
    if (isGoogle ? existingUser.googleId : existingUser.githubId) {
      return { error: 'already_linked' };
    }
    const user = await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        ...providerId,
        avatar: existingUser.avatar || profile.avatar,
        isVerified: true,
        // Whoever registered an unverified address may not own it, so their password must not survive the link
        ...(!existingUser.isVerified && { password: null }),
      },
      include: { collegeAdmin: true },
    });
    return { user };
  }

  const user = await prisma.user.create({
    data: {
      ...providerId,
      email,
      isVerified: true,
      username: await generateUsername(email.split('@')[0]),
      fullName: profile.fullName,
      avatar: profile.avatar,
    },
    include: { collegeAdmin: true },
  });
  return { user };
};

const verify = (provider: OAuthProvider) =>
  async (_accessToken: string, _refreshToken: string, profile: any, done: any) => {
    try {
      const { user, error } = await findOrCreateOAuthUser({
        provider,
        id: String(profile.id),
        emails: profile.emails ?? [],
        fullName: profile.displayName || profile.username,
        avatar: profile.photos?.[0]?.value,
      });
      done(null, user ?? false, error && { message: error });
    } catch (error) {
      done(error, false);
    }
  };

if (isProviderEnabled('google')) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: credentials.google.clientID!,
        clientSecret: credentials.google.clientSecret!,
        callbackURL: '/api/auth/google/callback',
      },
      verify('google')
    )
  );
}

if (isProviderEnabled('github')) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: credentials.github.clientID!,
        clientSecret: credentials.github.clientSecret!,
        callbackURL: '/api/auth/github/callback',
        scope: ['user:email'],
        allRawEmails: true,
      } as any,
      verify('github')
    )
  );
}

export default passport;
