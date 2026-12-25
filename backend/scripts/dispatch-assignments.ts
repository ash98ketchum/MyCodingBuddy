import prisma from '../src/config/database';
import { EmailService } from '../src/services/email.service';
import { buildAssignmentEmail } from '../src/services/assignment.service';

async function main() {
    if (!EmailService.isConfigured()) {
        throw new Error('SMTP_HOST is not set, so no assignment emails can be sent.');
    }

    console.log("🔍 Checking for PENDING daily assignments...");

    const pendingAssignments = await prisma.dailyAssignment.findMany({
        where: { status: 'PENDING' },
        include: { student: true, problem: true }
    });

    if (pendingAssignments.length === 0) {
        console.log("✅ No pending assignments found.");
        return;
    }

    console.log(`✉️  Found ${pendingAssignments.length} pending assignment(s). Dispatching emails...`);
    let sent = 0;

    for (const { id, student, problem } of pendingAssignments) {
        const { subject, html } = buildAssignmentEmail(student.name, problem);

        if (await EmailService.sendEmail(student.email, subject, html)) {
            await prisma.dailyAssignment.update({ where: { id }, data: { status: 'SENT' } });
            sent++;
        } else {
            console.error(`❌ Failed to send to ${student.email}`);
        }
    }

    console.log(`🎉 Dispatch complete: ${sent} of ${pendingAssignments.length} sent.`);
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
