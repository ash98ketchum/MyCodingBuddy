import prisma from '../src/config/database';
import { EmailService } from '../src/services/email.service';
import { buildAssignmentEmail } from '../src/services/assignment.service';

async function main() {
    const [email, problemSlug = 'two-sum'] = process.argv.slice(2);
    if (!email) {
        throw new Error('Usage: npx tsx scripts/send-real-email.ts <recipient-email> [problem-slug]');
    }

    const problem = await prisma.problem.findUnique({ where: { slug: problemSlug } });
    if (!problem) {
        throw new Error(`Problem '${problemSlug}' not found`);
    }

    const { subject, html } = buildAssignmentEmail('Student', problem);
    console.log(`📧 Sending assignment email to ${email}...`);

    if (!(await EmailService.sendEmail(email, subject, html))) {
        throw new Error('Failed to send email. Check your SMTP configuration.');
    }
    console.log('✅ Email sent successfully!');
}

main()
    .catch((error) => {
        console.error(`❌ ${error.message}`);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
