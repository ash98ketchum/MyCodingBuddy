import nodemailer, { Transporter } from 'nodemailer';
import { config } from 'dotenv';
config();

interface EmailOptions {
    replyTo?: string;
    attachments?: { filename: string; content: string | Buffer }[];
}

const HTML_ENTITIES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

export const escapeHtml = (value: unknown): string =>
    String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);

export class EmailService {
    private static transporter: Transporter | null = null;

    static isConfigured(): boolean {
        return Boolean(process.env.SMTP_HOST);
    }

    private static getTransporter(): Transporter {
        if (!this.transporter) {
            const port = parseInt(process.env.SMTP_PORT || '587', 10);
            this.transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port,
                secure: process.env.SMTP_SECURE === 'true' || port === 465,
                auth: process.env.SMTP_USER
                    ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
                    : undefined,
                connectionTimeout: 10_000,
                greetingTimeout: 10_000,
                socketTimeout: 20_000,
            });
        }
        return this.transporter;
    }

    /**
     * Sends one email. Resolves to false (never throws) when SMTP is not
     * configured or delivery fails, so callers must check the result.
     */
    static async sendEmail(to: string, subject: string, html: string, options: EmailOptions = {}): Promise<boolean> {
        if (!this.isConfigured()) {
            console.warn('⚠️ SMTP_HOST is not set. Email not sent.');
            return false;
        }

        try {
            const info = await this.getTransporter().sendMail({
                from: process.env.SMTP_FROM || process.env.SMTP_USER || '"MyCodingBuddy" <no-reply@mycodingbuddy.com>',
                to,
                subject,
                html,
                replyTo: options.replyTo,
                attachments: options.attachments,
            });

            console.log('✅ Email sent: %s', info.messageId);
            return true;
        } catch (error: any) {
            console.error('❌ Error sending email:', error.message);
            return false;
        }
    }
}
