import crypto from 'crypto';
import { z } from 'zod';
import prisma from '../../config/database';
import { EmailService, escapeHtml } from '../../services/email.service';
import { frontendUrl } from '../../utils/frontend';
import { AppError } from '../../middleware/error';

const INVITE_VALID_DAYS = 7;
const SEND_BATCH_SIZE = 10;

const expiryDate = () => new Date(Date.now() + INVITE_VALID_DAYS * 24 * 60 * 60 * 1000);

async function findOrCreateCollege(collegeId: string) {
    const college = await prisma.college.findUnique({ where: { id: collegeId } });
    if (college) return college;

    const [program, student] = await Promise.all([
        prisma.program.findUnique({ where: { id: collegeId } }),
        prisma.programStudent.findFirst({ where: { programId: collegeId } })
    ]);
    if (!program && !student) {
        throw new AppError('College or program not found', 404);
    }

    return prisma.college.upsert({
        where: { id: collegeId },
        update: {},
        create: { id: collegeId, name: program?.name || collegeId.replace(/_/g, ' ') }
    });
}

function buildInvitationEmail(collegeName: string, studentName: string, token: string) {
    const college = escapeHtml(collegeName);
    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: Arial; padding: 20px;">
        <h2>Welcome to ${college}!</h2>
        <p>Hello ${escapeHtml(studentName)},</p>
        <p>You have been registered for the ${college} coding program. The program's administrators can see your coding activity on MyCodingBuddy.</p>

        <p><strong>If you want to participate:</strong> no action is needed. Sign up or log in at <a href="${escapeHtml(frontendUrl(''))}">MyCodingBuddy</a> with this email address and start solving problems.</p>
        <br />
        <p style="font-size: 12px; color: #666;">
          <strong>If you want to opt out:</strong> use the link below and confirm to remove yourself from this program.
        </p>
        <a href="${escapeHtml(frontendUrl(`/opt-out/${token}`))}" style="padding: 10px 15px; background: #e53e3e; color: white; text-decoration: none; border-radius: 5px;">Opt Out of Program</a>
      </body>
      </html>
    `;
}

export const collegeInvitationService = {
    /**
     * Bulk invite students by email. A student is enrolled only once their
     * invitation email, which carries the opt-out link, has been sent.
     */
    async inviteStudents(collegeId: string, emails: string[]) {
        if (!EmailService.isConfigured()) {
            throw new AppError('Email is not configured on this server (SMTP_HOST is missing), so no invitations were sent', 503);
        }
        const college = await findOrCreateCollege(collegeId);
        const uniqueEmails = [...new Set(emails.map((e) => e.toLowerCase().trim()).filter(Boolean))];

        const results = {
            invited: 0,
            alreadyEnrolled: 0,
            optedOut: 0,
            errors: [] as string[]
        };

        const [collegeStudents, programStudents, invitations, users] = await Promise.all([
            prisma.collegeStudent.findMany({ where: { email: { in: uniqueEmails } } }),
            prisma.programStudent.findMany({ where: { email: { in: uniqueEmails } } }),
            prisma.collegeInvitation.findMany({ where: { collegeId, email: { in: uniqueEmails } } }),
            prisma.user.findMany({
                where: { email: { in: uniqueEmails, mode: 'insensitive' } },
                select: { email: true, fullName: true, username: true }
            })
        ]);

        const inviteOne = async (email: string) => {
            if (!z.string().email().safeParse(email).success) {
                results.errors.push(`${email} is not a valid email address`);
                return;
            }

            const enrolledIn = collegeStudents.find((s) => s.email === email)?.collegeId;
            const assignedTo = programStudents.find((s) => s.email === email)?.programId;
            if (enrolledIn === collegeId) {
                results.alreadyEnrolled++;
                return;
            }
            if (enrolledIn || (assignedTo && assignedTo !== collegeId)) {
                results.errors.push(`${email} already belongs to another program`);
                return;
            }
            if (invitations.some((i) => i.email === email && i.status === 'DECLINED')) {
                results.optedOut++;
                return;
            }

            const user = users.find((u) => u.email.toLowerCase() === email);
            const name = user?.fullName || user?.username || 'Student';

            const pending = invitations.find((i) => i.email === email && i.status === 'PENDING');
            const invitation = pending
                ? await prisma.collegeInvitation.update({ where: { id: pending.id }, data: { expiresAt: expiryDate() } })
                : await prisma.collegeInvitation.create({
                    data: { collegeId, email, token: crypto.randomBytes(32).toString('hex'), expiresAt: expiryDate() }
                });

            const sent = await EmailService.sendEmail(
                email,
                `You have been invited to join ${college.name}`,
                buildInvitationEmail(college.name, name, invitation.token)
            );
            if (!sent) {
                results.errors.push(`The invitation email to ${email} could not be sent, so they were not enrolled`);
                return;
            }

            await prisma.$transaction([
                prisma.collegeStudent.create({ data: { collegeId, email, name } }),
                prisma.programStudent.upsert({
                    where: { email },
                    update: {},
                    create: { programId: collegeId, email, name }
                })
            ]);
            results.invited++;
        };

        for (let i = 0; i < uniqueEmails.length; i += SEND_BATCH_SIZE) {
            await Promise.all(
                uniqueEmails.slice(i, i + SEND_BATCH_SIZE).map((email) =>
                    inviteOne(email).catch((error) => {
                        console.error('Invitation failed:', error);
                        results.errors.push(`Failed to invite ${email}`);
                    })
                )
            );
        }

        return results;
    },

    /**
     * Get all invitations for a given college
     */
    async getInvitations(collegeId: string) {
        return prisma.collegeInvitation.findMany({
            where: { collegeId },
            select: { id: true, email: true, status: true, expiresAt: true, createdAt: true },
            orderBy: { createdAt: 'desc' }
        });
    },

    /**
     * Removes a student from a program. Works after the invitation expires too,
     * because the student stays enrolled until they opt out.
     */
    async optOut(token: string) {
        const invitation = await prisma.collegeInvitation.findUnique({ where: { token } });

        if (!invitation) {
            throw new AppError('This opt-out link is not valid', 400);
        }
        const { collegeId, email } = invitation;
        const alreadyDeclined = invitation.status === 'DECLINED';

        await prisma.$transaction([
            prisma.collegeInvitation.updateMany({ where: { collegeId, email }, data: { status: 'DECLINED' } }),
            prisma.collegeStudent.deleteMany({ where: { collegeId, email } }),
            prisma.programStudent.deleteMany({ where: { programId: collegeId, email } })
        ]);

        return {
            message: alreadyDeclined
                ? 'You have already opted out.'
                : 'You have successfully opted out of the program.'
        };
    }
};
