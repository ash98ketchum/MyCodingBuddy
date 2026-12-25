import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    const email = process.env.ADMIN_EMAIL?.trim();
    const newPassword = process.env.ADMIN_PASSWORD;

    if (!email || !newPassword) {
        throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment or in backend/.env');
    }
    if (newPassword.length < 8) {
        throw new Error('ADMIN_PASSWORD must be at least 8 characters');
    }

    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
    const admin = admins.find((user) => user.email.toLowerCase() === email.toLowerCase());
    if (!admin) {
        throw new Error(`No admin account found for ${email}`);
    }

    await prisma.user.update({
        where: { id: admin.id },
        data: { password: await bcrypt.hash(newPassword, 10) }
    });

    console.log(`✅ Password for ${admin.email} was reset`);
}

main()
    .catch((e) => {
        console.error(e.message);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
