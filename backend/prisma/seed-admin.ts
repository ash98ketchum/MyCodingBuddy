// backend/prisma/seed-admin.ts
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';

// Load env from one level up (backend root)
dotenv.config({ path: path.join(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment or in backend/.env');
  }
  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  }

  const admin = {
    password: await bcrypt.hash(password, 10),
    role: 'ADMIN' as const,
    isVerified: true,
    isPremium: true,
  };

  // Older accounts may have an email with upper-case letters
  const candidates = await prisma.user.findMany({
    where: { email: { equals: email, mode: 'insensitive' } },
    orderBy: { createdAt: 'asc' },
  });
  const existing = candidates.find((user) => user.email.toLowerCase() === email);

  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: admin });
  } else {
    const usernameTaken = await prisma.user.findUnique({ where: { username: 'admin' } });
    await prisma.user.create({
      data: {
        ...admin,
        email,
        username: usernameTaken ? `admin-${Date.now().toString(36)}` : 'admin',
        fullName: 'Admin User',
      },
    });
  }

  console.log(`Admin user ${existing ? 'updated' : 'created'}: ${existing?.email ?? email}`);
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
