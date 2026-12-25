import cron from 'node-cron';
import { EODReportService } from './eodReports.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Initializes the EOD Report Background Job
 * Runs every day at 00:00 (Midnight) and covers the day that just ended
 */
export const initEODScheduler = () => {
    // Cron string: "0 0 * * *" means at minute 0 past hour 0.
    cron.schedule('0 0 * * *', async () => {
        const problem = EODReportService.getConfigurationProblem();
        if (problem) {
            console.warn(`⚠️ [CRON] EOD report skipped: ${problem}`);
            return;
        }

        console.log(`⏰ [CRON] Triggering automated EOD Report Generation at ${new Date().toISOString()}`);
        try {
            await EODReportService.generateAndSendReports(new Date(Date.now() - DAY_MS));
        } catch (error) {
            console.error('❌ [CRON] EOD report failed:', error);
        }
    }, {
        timezone: "Asia/Kolkata" // Or read from process.env if specified
    });

    console.log("🕒 EOD Report Scheduler Initialized.");
};
