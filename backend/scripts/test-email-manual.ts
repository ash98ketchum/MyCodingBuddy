import { EmailService } from '../src/services/email.service';

async function main() {
    const [email] = process.argv.slice(2);
    if (!email) {
        throw new Error('Usage: npx tsx scripts/test-email-manual.ts <recipient-email>');
    }

    console.log(`📧 Sending test email to ${email}...`);
    const sent = await EmailService.sendEmail(
        email,
        'MyCodingBuddy test email',
        '<p>SMTP is configured correctly.</p>'
    );
    if (!sent) {
        throw new Error('Failed to send email. Check your SMTP configuration.');
    }
    console.log('✅ Email sent successfully!');
}

main().catch((error) => {
    console.error(`❌ ${error.message}`);
    process.exitCode = 1;
});
