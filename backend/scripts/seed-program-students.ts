import prisma from '../src/config/database';

const PROGRAM_ID = 'COLLEGE_2026';

async function main() {
    const emails = process.argv.slice(2);
    if (emails.length === 0) {
        throw new Error('Usage: npx tsx scripts/seed-program-students.ts <email> [email...]');
    }

    await prisma.program.upsert({
        where: { id: PROGRAM_ID },
        update: {},
        create: { id: PROGRAM_ID, name: 'College 2026', startDate: new Date() }
    });

    for (const rawEmail of emails) {
        const email = rawEmail.toLowerCase().trim();
        await prisma.programStudent.upsert({
            where: { email },
            update: {},
            create: { email, name: email.split('@')[0], programId: PROGRAM_ID }
        });
        console.log(`✅ ${email} is in ${PROGRAM_ID}`);
    }
}

main()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
