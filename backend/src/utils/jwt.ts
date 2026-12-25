// backend/src/utils/jwt.ts
import { createHmac } from 'crypto';
import { sign, verify, decode } from 'jsonwebtoken';
import { config } from '@/config';

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
  collegeId?: string;
}

export const generateToken = (payload: JwtPayload): string => {
  return sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  } as any);
};

export const verifyToken = (token: string): JwtPayload => {
  try {
    return verify(token, config.jwt.secret) as JwtPayload;
  } catch (error) {
    throw new Error('Invalid or expired token');
  }
};

export const decodeToken = (token: string): JwtPayload | null => {
  try {
    return decode(token) as JwtPayload;
  } catch (error) {
    return null;
  }
};

interface TokenUser {
  id: string;
  email: string;
  role: string;
  collegeAdmin?: { collegeId: string } | null;
}

export const generateUserToken = (user: TokenUser): string =>
  generateToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    collegeId: user.collegeAdmin?.collegeId || undefined,
  });

// Separate secrets keep these tokens from being accepted as login tokens
const deriveSecret = (purpose: string) =>
  createHmac('sha256', config.jwt.secret).update(purpose).digest('hex');

// The password hash is part of the secret, so a token stops working once the password changes
const resetSecret = (passwordHash: string | null) =>
  deriveSecret(`password-reset:${passwordHash ?? ''}`);

export const generateResetToken = (user: { id: string; password: string | null }): string =>
  sign({ userId: user.id }, resetSecret(user.password), { expiresIn: '30m' });

export const isValidResetToken = (token: string, user: { id: string; password: string | null }): boolean => {
  try {
    return (verify(token, resetSecret(user.password)) as { userId?: string }).userId === user.id;
  } catch {
    return false;
  }
};

// The address is part of the token, so a link stops working if the account's email changes
export const generateEmailToken = (user: { id: string; email: string }): string =>
  sign({ userId: user.id, email: user.email }, deriveSecret('email-verification'), { expiresIn: '24h' });

/** Returns whose address the link confirms, or null if the link is invalid or expired. */
export const readEmailToken = (token: string): { userId: string; email: string } | null => {
  try {
    return verify(token, deriveSecret('email-verification')) as { userId: string; email: string };
  } catch {
    return null;
  }
};

export const signOAuthState = (provider: string, nonce: string): string =>
  sign({ provider, nonce }, deriveSecret('oauth-state'), { expiresIn: '10m' });

export const isValidOAuthState = (cookie: unknown, provider: string, nonce: unknown): boolean => {
  if (typeof cookie !== 'string' || typeof nonce !== 'string') return false;
  try {
    const state = verify(cookie, deriveSecret('oauth-state')) as { provider?: string; nonce?: string };
    return state.provider === provider && state.nonce === nonce;
  } catch {
    return false;
  }
};
