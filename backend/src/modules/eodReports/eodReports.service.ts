import ExcelJS from 'exceljs';
import { Problem, ProgramStudent } from '@prisma/client';
import prisma from '../../config/database';
import { AppError } from '../../middleware/error';
import { GroqService } from '../../services/groq.service';
import { EmailService } from '../../services/email.service';
import { getSubmissionsByEmail, StudentSubmission, submissionsFor } from '../../services/assignment.service';

const NOT_TRACKED = 'Not tracked';

interface ReportRow {
    student: ProgramStudent;
    problem: Problem;
    submissions: StudentSubmission[];
    solution?: StudentSubmission;
}

const startOfToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
};

export class EODReportService {
    static getConfigurationProblem(): string | null {
        if (!process.env.ADMIN_EMAIL) return 'ADMIN_EMAIL is not set, so there is nobody to send the report to';
        if (!EmailService.isConfigured()) return 'Email is not configured on this server (SMTP_HOST is missing)';
        return null;
    }

    static async generateWorkbook(since: Date = startOfToday()): Promise<ExcelJS.Workbook | null> {
        console.log("📊 Starting EOD Report Generation...");

        const assignments = await prisma.dailyAssignment.findMany({
            where: { date: { gte: since } },
            include: { student: true, problem: true },
            orderBy: { date: 'asc' }
        });

        if (assignments.length === 0) {
            console.log("⚠️ No assignments in this period, skipping EOD report.");
            return null;
        }

        const submissionsByEmail = await getSubmissionsByEmail(
            [...new Set(assignments.map((a) => a.student.email))],
            { problemIds: [...new Set(assignments.map((a) => a.problemId))] }
        );

        const rows: ReportRow[] = assignments.map(({ student, problem }) => {
            const submissions = submissionsFor(submissionsByEmail, student.email).filter((s) => s.problemId === problem.id);
            return { student, problem, submissions, solution: submissions.find((s) => s.verdict === 'ACCEPTED') };
        });

        // Build Workbook
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'MyCodingBuddy Admin';
        workbook.created = new Date();

        this.buildPerformanceSheet(workbook, rows);
        await this.buildQualitySheet(workbook, rows);
        this.buildIntegritySheet(workbook, rows);

        return workbook;
    }

    /**
     * Entry point to generate the EOD workbook and email it to ADMIN_EMAIL
     */
    static async generateAndSendReports(since?: Date): Promise<'sent' | 'no-assignments'> {
        const problem = this.getConfigurationProblem();
        if (problem) throw new AppError(problem, 503);

        const workbook = await this.generateWorkbook(since);
        if (!workbook) return 'no-assignments';

        const content = Buffer.from((await workbook.xlsx.writeBuffer()) as ArrayBuffer);
        const dateStr = (since || new Date()).toISOString().split('T')[0];
        const html = `
            <h2>Admin EOD Report: ${dateStr}</h2>
            <p>Attached are the Performance, Code Quality, and Integrity sheets for the college coding program.</p>
        `;

        const sent = await EmailService.sendEmail(process.env.ADMIN_EMAIL!, `EOD Analytics Report - ${dateStr}`, html, {
            attachments: [{ filename: `EOD_Report_${dateStr}.xlsx`, content }]
        });
        if (!sent) throw new AppError('The report was generated but the email could not be sent', 502);

        console.log("✅ EOD Report Generated and Emailed Successfully.");
        return 'sent';
    }

    private static styleHeader(sheet: ExcelJS.Worksheet, argb: string) {
        sheet.getRow(1).font = { bold: true };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
    }

    private static buildPerformanceSheet(workbook: ExcelJS.Workbook, rows: ReportRow[]) {
        const sheet = workbook.addWorksheet('1. Performance');

        sheet.columns = [
            { header: 'Student Name', key: 'name', width: 25 },
            { header: 'Email', key: 'email', width: 30 },
            { header: 'Assigned Problem', key: 'problem', width: 30 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Submission Time', key: 'time', width: 25 },
            { header: 'Execution Time (ms)', key: 'executionTime', width: 20 },
            { header: 'Language', key: 'lang', width: 15 },
            { header: 'Attempt Count', key: 'attempts', width: 15 },
        ];
        this.styleHeader(sheet, 'FFD3D3D3');

        for (const { student, problem, submissions, solution } of rows) {
            const submission = solution || submissions[0];
            sheet.addRow({
                name: student.name,
                email: student.email,
                problem: problem.title,
                status: solution ? 'COMPLETED' : submission ? 'ATTEMPTED' : 'NOT STARTED',
                time: submission ? submission.createdAt.toLocaleString() : 'N/A',
                executionTime: submission?.executionTime ?? 'N/A',
                lang: submission?.language || 'N/A',
                attempts: submissions.length
            });
        }
    }

    private static async buildQualitySheet(workbook: ExcelJS.Workbook, rows: ReportRow[]) {
        const sheet = workbook.addWorksheet('2. Code Quality (AI)');

        sheet.columns = [
            { header: 'Student Name', key: 'name', width: 25 },
            { header: 'Problem', key: 'problem', width: 30 },
            { header: 'Approach Rating', key: 'approach', width: 25 },
            { header: 'Code Quality', key: 'quality', width: 20 },
            { header: 'Improvement Suggestions', key: 'suggestions', width: 70 }
        ];
        this.styleHeader(sheet, 'FFADD8E6');

        for (const { student, problem, submissions, solution } of rows) {
            const submission = solution || submissions[0];
            if (!submission) {
                sheet.addRow({ name: student.name, problem: problem.title, approach: 'No Code Submitted' });
                continue;
            }

            const evaluation = await GroqService.evaluateSubmission(problem.description, submission.code);
            sheet.addRow({
                name: student.name,
                problem: problem.title,
                approach: evaluation?.approachQuality || 'Not evaluated',
                quality: evaluation?.codeQuality || 'Not evaluated',
                suggestions: evaluation?.optimizationFeedback
                    || (GroqService.isConfigured() ? 'AI service unavailable' : 'GROQ_API_KEY is not configured')
            });
        }
    }

    private static buildIntegritySheet(workbook: ExcelJS.Workbook, rows: ReportRow[]) {
        const sheet = workbook.addWorksheet('3. Integrity');

        sheet.columns = [
            { header: 'Student Name', key: 'name', width: 25 },
            { header: 'Problem', key: 'problem', width: 30 },
            { header: 'Copy-Paste Detected', key: 'copyPaste', width: 20 },
            { header: 'Tab Switches', key: 'tabSwitch', width: 20 },
            { header: 'Final Status', key: 'status', width: 20 }
        ];
        this.styleHeader(sheet, 'FFFFB6C1');

        for (const { student, problem, submissions } of rows) {
            sheet.addRow({
                name: student.name,
                problem: problem.title,
                copyPaste: NOT_TRACKED,
                tabSwitch: NOT_TRACKED,
                status: submissions.length > 0 ? 'Not assessed' : 'No submission'
            });
        }
    }
}
