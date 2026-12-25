import prisma from '@/config/database';

// "Maya" and "maya" look alike, so only one of them may exist. LIKE wildcards such as "_" are
// legal in usernames, so candidates are compared again here.
export const isUsernameTaken = async (username: string, exceptUserId?: string): Promise<boolean> => {
  const candidates = await prisma.user.findMany({
    where: { username: { equals: username, mode: 'insensitive' }, id: { not: exceptUserId } },
    select: { username: true },
  });
  return candidates.some((user) => user.username.toLowerCase() === username.toLowerCase());
};
