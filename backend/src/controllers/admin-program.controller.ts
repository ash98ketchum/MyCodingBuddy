import { Request, Response } from 'express';
import { Program } from '@prisma/client';
import { z } from 'zod';
import prisma from '../config/database';
import { AppError } from '../middleware/error';
import { EmailService } from '../services/email.service';
import { publicProblem } from '../services/problemVisibility.service';
import { buildAssignmentEmail, getSubmissionsByEmail, solvedProblemIds, submissionsFor } from '../services/assignment.service';

// --- Simple Bloom Filter Implementation ---
// Size: 2^15 bits = 32,768 bits = 4096 bytes.
// Hash functions: 3
const BIT_SIZE = 32768;
const HASH_COUNT = 3;

function fnv1a(str: string): number {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return hash >>> 0;
}

function getHashIndices(str: string): number[] {
    const indices: number[] = [];
    for (let i = 0; i < HASH_COUNT; i++) {
        const hash = fnv1a(`${str}_${i}`);
        indices.push(hash % BIT_SIZE);
    }
    return indices;
}

const createProgramSchema = z.object({
    name: z.string({ required_error: 'Program name is required' }).trim().min(2, 'Program name is too short').max(100, 'Program name is too long'),
    description: z.string().trim().max(1000, 'Description is too long').optional(),
    startDate: z.coerce.date({ errorMap: () => ({ message: 'A valid start date is required' }) })
});

const assignSchema = z.object({
    studentId: z.string().min(1).max(64),
    problemId: z.string().min(1).max(64)
});

const toProgramId = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** Programs that exist only as a programId on students have no stored name or start date. */
const describeProgram = (id: string, program: Program | null | undefined, students: number, assignments: number) => ({
    id,
    name: program?.name || id.replace(/_/g, ' '),
    description: program?.description || null,
    startDate: program?.startDate || null,
    isActive: program?.isActive ?? true,
    createdAt: program?.createdAt || null,
    _count: { students, assignments }
});

export const adminProgramController = {
    /**
     * @route GET /api/admin/program/bloom
     * @desc Generates and returns a compressed Bloom filter (hex string) of all ProgramStudent emails.
     *       The frontend will replicate the exact hashing logic to check for probable existence.
     */
    getBloomFilter: async (req: Request, res: Response) => {
        const students = await prisma.programStudent.findMany({
            select: { email: true }
        });

        // Initialize bit array (Uint8Array, each element is 8 bits)
        const buffer = new Uint8Array(Math.ceil(BIT_SIZE / 8));

        students.forEach(s => {
            getHashIndices(s.email.toLowerCase().trim()).forEach(idx => {
                buffer[Math.floor(idx / 8)] |= (1 << (idx % 8));
            });
        });

        res.json({
            success: true,
            data: {
                filter: Buffer.from(buffer).toString('hex'),
                bitSize: BIT_SIZE,
                hashCount: HASH_COUNT
            }
        });
    },

    /**
     * @route GET /api/admin/program/list
     * @desc Lists stored programs plus any programId that exists only on students.
     */
    getPrograms: async (req: Request, res: Response) => {
        const [programs, students, assignments] = await Promise.all([
            prisma.program.findMany({ orderBy: { createdAt: 'asc' } }),
            prisma.programStudent.groupBy({ by: ['programId'], _count: { id: true } }),
            prisma.dailyAssignment.groupBy({ by: ['programId'], _count: { id: true } })
        ]);

        const ids = [...new Set([...programs.map(p => p.id), ...students.map(s => s.programId)])];

        res.json(ids.map(id => describeProgram(
            id,
            programs.find(p => p.id === id),
            students.find(s => s.programId === id)?._count.id || 0,
            assignments.find(a => a.programId === id)?._count.id || 0
        )));
    },

    /**
     * @route POST /api/admin/program/create
     * @desc Creates a program. Its ID is derived from the name, e.g. "College 2026" -> COLLEGE_2026
     */
    createProgram: async (req: Request, res: Response) => {
        const parsed = createProgramSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new AppError(parsed.error.errors[0].message, 400);
        }
        const { name, description, startDate } = parsed.data;

        const id = toProgramId(name);
        if (!id) {
            throw new AppError('Program name must contain letters or numbers', 400);
        }
        if (await prisma.program.findUnique({ where: { id } })) {
            throw new AppError(`Program ${id} already exists`, 409);
        }

        const [program, students, assignments] = await Promise.all([
            prisma.program.create({ data: { id, name, description, startDate } }),
            prisma.programStudent.count({ where: { programId: id } }),
            prisma.dailyAssignment.count({ where: { programId: id } })
        ]);

        res.status(201).json({
            success: true,
            message: 'Program created',
            data: describeProgram(id, program, students, assignments)
        });
    },

    /**
     * @route GET /api/admin/program/details/:id
     * @desc Program details with its students and how many assigned problems each has solved
     */
    getProgramDetails: async (req: Request, res: Response) => {
        const id = req.params.id as string;

        const [program, students] = await Promise.all([
            prisma.program.findUnique({ where: { id } }),
            prisma.programStudent.findMany({
                where: { programId: id },
                select: { id: true, name: true, email: true, assignments: { select: { problemId: true } } },
                orderBy: { name: 'asc' }
            })
        ]);
        if (!program && students.length === 0) {
            throw new AppError('Program not found', 404);
        }

        const submissionsByEmail = await getSubmissionsByEmail(students.map(s => s.email));
        const studentRows = students.map(({ assignments, ...student }) => {
            const solved = solvedProblemIds(submissionsFor(submissionsByEmail, student.email));
            return {
                ...student,
                assigned: assignments.length,
                completed: assignments.filter(a => solved.has(a.problemId)).length
            };
        });

        res.json({
            ...describeProgram(id, program, students.length, studentRows.reduce((total, s) => total + s.assigned, 0)),
            students: studentRows
        });
    },

    /**
     * @route GET /api/admin/program/students/verify
     * @desc Exact DB lookup for a student when Bloom filter says "probably exists"
     */
    verifyStudent: async (req: Request, res: Response) => {
        const { email } = req.query;
        if (!email || typeof email !== 'string') {
            throw new AppError('Email is required', 400);
        }

        const student = await prisma.programStudent.findUnique({
            where: { email: email.toLowerCase().trim() }
        });

        res.json({
            success: true,
            data: student // Null if not found
        });
    },

    /**
     * @route GET /api/admin/program/problems
     * @desc Retrieves problems for the assignment dropdown
     */
    getProblems: async (req: Request, res: Response) => {
        const problems = await prisma.problem.findMany({
            where: publicProblem(),
            select: {
                id: true,
                title: true,
                difficulty: true,
                rating: true,
                tags: true
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        res.json({
            success: true,
            data: problems
        });
    },

    /**
     * @route POST /api/admin/program/assign
     * @desc Assigns a specific problem to a student by creating a DailyAssignment
     */
    assignProblem: async (req: Request, res: Response) => {
        const parsed = assignSchema.safeParse(req.body);
        if (!parsed.success) {
            throw new AppError('Student ID and Problem ID are required', 400);
        }
        const { studentId, problemId } = parsed.data;

        const [student, problem] = await Promise.all([
            prisma.programStudent.findUnique({ where: { id: studentId } }),
            prisma.problem.findFirst({ where: { id: problemId, ...publicProblem() } })
        ]);
        if (!student) throw new AppError('Student not found', 404);
        if (!problem) throw new AppError('Problem not found', 404);

        const existing = await prisma.dailyAssignment.findFirst({
            where: {
                studentId,
                problemId,
                date: { gte: new Date(new Date().setHours(0, 0, 0, 0)) }
            }
        });

        if (existing) {
            throw new AppError('This problem was already assigned to the student today', 400);
        }

        const assignment = await prisma.dailyAssignment.create({
            data: {
                studentId,
                problemId,
                programId: student.programId,
                status: 'PENDING'
            }
        });

        // Dispatch in the background so the admin is not kept waiting for SMTP
        const sendAssignmentEmail = async () => {
            const { subject, html } = buildAssignmentEmail(student.name, problem);
            if (await EmailService.sendEmail(student.email, subject, html)) {
                await prisma.dailyAssignment.updateMany({
                    where: { id: assignment.id },
                    data: { status: 'SENT' }
                });
            }
        };
        const canEmail = EmailService.isConfigured();
        if (canEmail) {
            sendAssignmentEmail().catch(err => console.error('⚠️ Async email dispatch failed:', err));
        }

        res.status(201).json({
            success: true,
            message: canEmail
                ? 'Problem assigned. The student will get an email shortly.'
                : 'Problem assigned, but no email was sent because email is not configured on this server.',
            data: assignment
        });
    }
};
