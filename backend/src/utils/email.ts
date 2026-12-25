import prisma from '@/config/database';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Accounts created before emails were normalized may contain upper-case letters.
// Prisma's insensitive match is an ILIKE, where "_" is a wildcard, so results are re-checked.
export const findUserByEmail = async (email: string) => {
  const typed = email.trim();
  const normalized = normalizeEmail(email);

  const candidates = await prisma.user.findMany({
    where: { email: { equals: normalized, mode: 'insensitive' } },
    include: { collegeAdmin: true },
    orderBy: { createdAt: 'asc' },
  });
  const matches = candidates.filter((user) => user.email.toLowerCase() === normalized);

  return (
    matches.find((user) => user.email === typed) ??
    matches.find((user) => user.email === normalized) ??
    matches[0] ??
    null
  );
};
