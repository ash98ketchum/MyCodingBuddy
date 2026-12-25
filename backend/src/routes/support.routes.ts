import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { AppError } from '../middleware/error';
import { EmailService, escapeHtml } from '../services/email.service';

const router = Router();

const text = (label: string, max: number) =>
    z.string({ required_error: `${label} is required` })
        .trim()
        .min(1, `${label} is required`)
        .max(max, `${label} must be ${max} characters or fewer`);

const email = z.string({ required_error: 'Email is required' }).trim().email('Enter a valid email address').max(254);
const optionalEmail = email.optional().or(z.literal('').transform(() => undefined));

const contactSchema = z.object({
    name: text('Name', 100),
    email,
    subject: text('Subject', 200),
    message: text('Message', 5000),
});

const bugReportSchema = z.object({
    title: text('Title', 200),
    severity: z.enum(['low', 'medium', 'high']),
    description: text('Description', 5000),
    steps: text('Steps to reproduce', 5000),
    environment: z.string().trim().max(200, 'Environment must be 200 characters or fewer').optional(),
    email: optionalEmail,
});

const featureRequestSchema = z.object({
    request: text('Request', 2000),
    email: optionalEmail,
});

const supportForm = <T extends z.ZodTypeAny>(schema: T, kind: string, title: (data: z.infer<T>) => string) =>
    asyncHandler(async (req: Request, res: Response) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            throw new AppError(parsed.error.errors[0].message, 400);
        }

        const to = process.env.SUPPORT_EMAIL || process.env.ADMIN_EMAIL;
        if (!to || !EmailService.isConfigured()) {
            throw new AppError('Your message was not sent: email is not set up on this server yet.', 503);
        }

        const fields = Object.entries(parsed.data)
            .filter(([, value]) => value)
            .map(([key, value]) => `<p><strong>${escapeHtml(key)}</strong></p><p style="white-space: pre-wrap;">${escapeHtml(value)}</p>`)
            .join('');

        const sent = await EmailService.sendEmail(to, `[${kind}] ${title(parsed.data)}`, `<h2>${kind}</h2>${fields}`, {
            replyTo: parsed.data.email,
        });
        if (!sent) {
            throw new AppError('Your message could not be sent. Please try again later.', 503);
        }

        res.status(201).json({ success: true, message: 'Your message has been sent.' });
    });

router.post('/contact', supportForm(contactSchema, 'Contact', (data) => data.subject));
router.post('/bug-report', supportForm(bugReportSchema, 'Bug report', (data) => `${data.severity}: ${data.title}`));
router.post('/feature-request', supportForm(featureRequestSchema, 'Feature request', (data) => data.request.slice(0, 80)));

export default router;
