import { Request, Response } from 'express';
import { EODReportService } from './eodReports.service';
import { AppError } from '../../middleware/error';

// In-memory status tracking for the admin dashboard
const reportStatus = {
    isGenerating: false,
    lastGeneratedAt: null as Date | null,
    statusMessage: 'Idle'
};

export const eodReportsController = {
    triggerManualReport: async (req: Request, res: Response) => {
        const problem = EODReportService.getConfigurationProblem();
        if (problem) {
            throw new AppError(problem, 503);
        }
        if (reportStatus.isGenerating) {
            throw new AppError('Report is already generating.', 400);
        }

        reportStatus.isGenerating = true;
        reportStatus.statusMessage = 'Generating EOD report...';

        // Do not await to avoid blocking the HTTP request
        EODReportService.generateAndSendReports()
            .then((outcome) => {
                if (outcome === 'sent') {
                    reportStatus.lastGeneratedAt = new Date();
                    reportStatus.statusMessage = 'Report emailed';
                } else {
                    reportStatus.statusMessage = 'Skipped: no assignments today';
                }
            })
            .catch((err) => {
                reportStatus.statusMessage = err instanceof AppError ? `Failed: ${err.message}` : 'Failed due to an error';
                console.error('❌ EOD Report Generation Error:', err);
            })
            .finally(() => {
                reportStatus.isGenerating = false;
            });

        res.json({
            success: true,
            message: 'Generating the report. It will be emailed when it is ready.'
        });
    },

    downloadReport: async (req: Request, res: Response) => {
        const workbook = await EODReportService.generateWorkbook();
        if (!workbook) {
            throw new AppError('There are no assignments today, so there is no report to download.', 404);
        }

        const buffer = await workbook.xlsx.writeBuffer();
        const dateStr = new Date().toISOString().split('T')[0];

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=EOD_Report_${dateStr}.xlsx`);
        res.send(Buffer.from(buffer as ArrayBuffer));
    },

    getReportStatus: async (req: Request, res: Response) => {
        res.json({ success: true, data: reportStatus });
    }
};
