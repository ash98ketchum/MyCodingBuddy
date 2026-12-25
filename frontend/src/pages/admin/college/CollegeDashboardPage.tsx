import React, { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useCollegeDashboardStore } from '../../../store/collegeDashboardStore';
import { CollegeOverviewCards } from '../../../components/admin/college/CollegeOverviewCards';
import { CollegePerformanceCharts } from '../../../components/admin/college/CollegePerformanceCharts';
import { CollegeIntegrityPanel } from '../../../components/admin/college/CollegeIntegrityPanel';
import { CollegeStudentSegmentation } from '../../../components/admin/college/CollegeStudentSegmentation';
import { CollegeProblemAnalytics } from '../../../components/admin/college/CollegeProblemAnalytics';
import { CollegeLeaderboardTable } from '../../../components/admin/college/CollegeLeaderboardTable';
import { CollegeInvitationsList } from '../../../components/admin/college/CollegeInvitationsList';
import { RefreshCw } from 'lucide-react';
import { LoadError } from '../../../components/ui';
import { motion } from 'framer-motion';

const CollegeDashboardPage: React.FC = () => {
    const { collegeId } = useParams<{ collegeId: string }>();
    const { fetchAll, isLoading, error } = useCollegeDashboardStore();

    useEffect(() => {
        if (collegeId) {
            fetchAll(collegeId);
        }
    }, [collegeId, fetchAll]);

    if (error) {
        return (
            <LoadError title="Could not load the analytics" onRetry={() => { if (collegeId) fetchAll(collegeId); }} />
        );
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-8 max-w-[1600px] mx-auto min-h-screen bg-gray-50/50"
        >
            {/* Header */}
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900 tracking-tight">College Analytics</h1>
                    <p className="text-gray-500 mt-1">{collegeId}</p>
                </div>
                <div className="flex gap-4">
                    <button
                        onClick={() => collegeId && fetchAll(collegeId)}
                        disabled={isLoading}
                        className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium shadow-sm"
                    >
                        <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-accent' : ''}`} />
                        Refresh Data
                    </button>
                </div>
            </div>

            {/* Main Content Grid */}
            <CollegeOverviewCards />

            <CollegePerformanceCharts />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <CollegeIntegrityPanel />
                <CollegeStudentSegmentation />
            </div>

            <CollegeProblemAnalytics />

            <CollegeLeaderboardTable />

            {/* Student Invitations Panel */}
            {collegeId && <CollegeInvitationsList collegeId={collegeId} />}

        </motion.div>
    );
};

export default CollegeDashboardPage;
