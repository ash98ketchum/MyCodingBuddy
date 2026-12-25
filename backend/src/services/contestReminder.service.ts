import prisma from '@/config/database';
import { frontendUrl } from '@/utils/frontend';
import { EmailService, escapeHtml } from './email.service';

export const REMINDER_LEAD_MS = 60 * 60 * 1000;

/** Runs every minute. Emails everyone whose contest starts within the hour, once. */
export async function sendContestReminders(now = new Date()) {
    if (!EmailService.isConfigured()) return;

    const due = await prisma.contestParticipant.findMany({
        where: {
            reminderSentAt: null,
            isBanned: false,
            contest: { status: 'UPCOMING', startTime: { gt: now, lte: new Date(now.getTime() + REMINDER_LEAD_MS) } },
        },
        select: {
            id: true,
            registeredAt: true,
            user: { select: { username: true, email: true } },
            contest: { select: { title: true, slug: true, startTime: true } },
        },
    });

    for (const { id, registeredAt, user, contest } of due) {
        // Claimed first, so two servers never send the same reminder
        const { count } = await prisma.contestParticipant.updateMany({
            where: { id, reminderSentAt: null },
            data: { reminderSentAt: now },
        });
        // Whoever signs up in the last hour knows that it is about to start
        if (count === 0 || registeredAt.getTime() > contest.startTime.getTime() - REMINDER_LEAD_MS) continue;

        const minutes = Math.max(1, Math.round((contest.startTime.getTime() - now.getTime()) / 60_000));
        await EmailService.sendEmail(
            user.email,
            `${contest.title} starts in ${minutes} minute${minutes === 1 ? '' : 's'}`,
            `<p>Hi ${escapeHtml(user.username)},</p>
<p>You are registered for <strong>${escapeHtml(contest.title)}</strong>. It starts in ${minutes} minute${minutes === 1 ? '' : 's'}.</p>
<p><a href="${frontendUrl(`/contests/${contest.slug}`)}">Open the contest</a></p>
<p>Can't make it? You can cancel your registration on that page until the contest starts.</p>`
        );
    }
}
