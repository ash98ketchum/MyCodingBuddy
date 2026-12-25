import { Request, Response } from 'express';
import { z } from 'zod';
import { collegeInvitationService } from './collegeInvitation.service';
import { AppError } from '../../middleware/error';

const MAX_INVITES = 200;

const inviteSchema = z.object({
    emails: z
        .array(z.string().trim().max(254), {
            required_error: 'A valid array of emails is required',
            invalid_type_error: 'A valid array of emails is required'
        })
        .min(1, 'Enter at least one email address')
        .max(MAX_INVITES, `You can invite at most ${MAX_INVITES} students at a time`)
});

const optOutSchema = z.object({
    token: z.string({ required_error: 'Opt-out token is required' }).min(1, 'Opt-out token is required').max(128)
});

const parse = <T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> => {
    const result = schema.safeParse(body);
    if (!result.success) throw new AppError(result.error.errors[0].message, 400);
    return result.data;
};

export const collegeInvitationController = {
    /**
     * @route POST /api/admin/college/:collegeId/invite-students
     * @desc Admins bulk invite students to a college via email
     */
    async inviteStudents(req: Request, res: Response) {
        const { emails } = parse(inviteSchema, req.body);
        const results = await collegeInvitationService.inviteStudents(req.params.collegeId as string, emails);

        res.json({
            success: true,
            message: 'Bulk invitation process completed',
            data: results
        });
    },

    /**
     * @route GET /api/admin/college/:collegeId/invitations
     * @desc Get a status list of all invitations for a college
     */
    async getInvitations(req: Request, res: Response) {
        const invitations = await collegeInvitationService.getInvitations(req.params.collegeId as string);
        res.json({ success: true, data: invitations });
    },

    /**
     * @route POST /api/admin/college/invitation/opt-out
     * @desc Public unauthenticated route for student opt-out link in email
     */
    async optOut(req: Request, res: Response) {
        const { token } = parse(optOutSchema, req.body);
        const response = await collegeInvitationService.optOut(token);
        res.json({ success: true, message: response.message });
    }
};
