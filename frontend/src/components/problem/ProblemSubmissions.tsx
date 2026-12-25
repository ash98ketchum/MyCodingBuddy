// frontend/src/components/problem/ProblemSubmissions.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle, XCircle, Clock, Database, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import api from '@/services/api';
import SignInPrompt from '@/components/problem/SignInPrompt';
import { useAuthStore } from '@/store';
import { formatMemory, formatTime, isPending, LANGUAGE_LABEL, verdictLabel } from '@/services/verdicts';
import { SubmissionDialog } from '@/components/SubmissionDialog';
import { Submission, Language } from '@/types';

type LoadCode = (code: string, language: Language) => void;
/** Contest attempts come without tests, time and memory; the opened submission has them. */
type ListedSubmission = Pick<Submission, 'id' | 'verdict' | 'language' | 'createdAt'> &
    Partial<Pick<Submission, 'judgeError' | 'testCasesPassed' | 'totalTestCases' | 'executionTime' | 'memoryUsed'>>;

const VERDICT_STYLE: Record<string, string> = {
    ACCEPTED: 'text-emerald-400',
    WRONG_ANSWER: 'text-rose-400',
    RUNTIME_ERROR: 'text-orange-400',
    COMPILATION_ERROR: 'text-purple-400',
    TIME_LIMIT_EXCEEDED: 'text-amber-400',
    MEMORY_LIMIT_EXCEEDED: 'text-blue-400',
    PENDING: 'text-gray-400',
    QUEUED: 'text-gray-400',
};

function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60_000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
}

export const ProblemSubmissions: React.FC<{ problemId: string; onLoadCode: LoadCode }> = ({ problemId, onLoadCode }) => {
    const [total, setTotal] = useState(0);
    const [submissions, setSubmissions] = useState<Submission[]>([]);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const signedIn = useAuthStore((state) => state.isAuthenticated && !state.isGuest);

    const fetchHistory = useCallback(async () => {
        setLoading(true);
        setFailed(false);
        try {
            const res = await api.getUserSubmissions({ problemId, limit: 20 });
            setSubmissions(res.data.submissions);
            setTotal(res.data.pagination.total);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, [problemId]);

    useEffect(() => { if (signedIn) fetchHistory(); }, [fetchHistory, signedIn]);

    if (!signedIn) return <SignInPrompt>Sign in to see your submissions for this problem.</SignInPrompt>;

    if (loading) {
        return (
            <div className="flex justify-center items-center py-16">
                <Loader2 className="w-6 h-6 animate-spin text-[#FFB22C]" />
            </div>
        );
    }

    if (failed) {
        return (
            <div className="py-16 text-center text-sm text-gray-400">
                <p>Could not load your submissions.</p>
                <button onClick={fetchHistory} className="mt-2 text-[#FFB22C] hover:underline">Try again</button>
            </div>
        );
    }

    return <SubmissionList submissions={submissions} total={total} onRefresh={fetchHistory} onLoadCode={onLoadCode} />;
};

interface ListProps {
    submissions: ListedSubmission[];
    total?: number;
    onRefresh: () => void;
    onLoadCode: LoadCode;
}

export const SubmissionList: React.FC<ListProps> = ({ submissions, total = submissions.length, onRefresh, onLoadCode }) => {
    const [openId, setOpenId] = useState<string | null>(null);

    if (submissions.length === 0) {
        return (
            <div className="flex flex-col items-center py-16 text-center gap-3">
                <XCircle size={36} className="text-gray-400" />
                <p className="text-gray-400 font-medium">No submissions yet</p>
                <p className="text-gray-400 text-sm">Submit your code to see your history here</p>
            </div>
        );
    }

    return (
        <div className="space-y-2 pb-10">
            <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">
                    {total > submissions.length ? `Latest ${submissions.length} of ${total} submissions` : `${total} ${total === 1 ? 'submission' : 'submissions'}`}
                </p>
                <button onClick={onRefresh} aria-label="Refresh submissions" className="p-1.5 hover:bg-[#2B303B] rounded-lg text-gray-500 hover:text-gray-300 transition-colors">
                    <RefreshCw size={13} />
                </button>
            </div>

                {submissions.map((sub) => (
                    <button
                        key={sub.id}
                        onClick={() => setOpenId(sub.id)}
                        title="View this submission"
                        className="w-full text-left flex items-center justify-between px-4 py-3 rounded-lg bg-[#15181E] hover:bg-[#1E2229] border border-[#2B303B] hover:border-[#383E4B] transition-all group"
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            {sub.verdict === 'ACCEPTED'
                                ? <CheckCircle size={15} className="text-emerald-400 flex-shrink-0" />
                                : sub.judgeError || isPending(sub)
                                    ? <Clock size={15} className="text-gray-400 flex-shrink-0" />
                                    : <XCircle size={15} className="text-rose-400 flex-shrink-0" />}
                            <div className="min-w-0">
                                <p className={`text-sm font-semibold ${sub.judgeError ? 'text-gray-400' : VERDICT_STYLE[sub.verdict] ?? 'text-gray-400'}`}>
                                    {verdictLabel(sub)}
                                </p>
                                <div className="flex items-center gap-3 mt-0.5">
                                    <span className="text-[11px] text-gray-500">{LANGUAGE_LABEL[sub.language] ?? sub.language}</span>
                                    {sub.testCasesPassed != null && sub.totalTestCases != null && (
                                        <span className="text-[11px] text-gray-400">{sub.testCasesPassed}/{sub.totalTestCases} cases</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 flex-shrink-0 text-[11px] text-gray-400">
                            {sub.executionTime != null && (
                                <span className="hidden sm:flex items-center gap-1"><Clock size={11} />{formatTime(sub.executionTime)}</span>
                            )}
                            {sub.memoryUsed != null && (
                                <span className="hidden sm:flex items-center gap-1"><Database size={11} />{formatMemory(sub.memoryUsed)}</span>
                            )}
                            <span>{timeAgo(sub.createdAt)}</span>
                            <ChevronRight size={13} className="text-gray-700 group-hover:text-gray-400 transition-colors" />
                        </div>
                    </button>
                ))}

            {openId && (
                <SubmissionDialog
                    id={openId}
                    onClose={() => setOpenId(null)}
                    onLoad={(submission) => {
                        onLoadCode(submission.code, submission.language);
                        setOpenId(null);
                    }}
                />
            )}
        </div>
    );
};

export default ProblemSubmissions;
