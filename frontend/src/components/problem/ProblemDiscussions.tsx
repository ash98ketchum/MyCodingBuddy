import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, Lock, MessageCircle, Plus } from 'lucide-react';
import api from '@/services/api';
import { toPlainText } from '@/services/plainText';
import { useAuthStore } from '@/store';
import { Discussion, Problem } from '@/types';
import { ConfirmEmailPrompt } from '@/components/ConfirmEmailPrompt';
import CreateDiscussionModal from '@/components/CreateDiscussionModal';
import SignInPrompt from './SignInPrompt';

const LIMIT = 20;

/** The threads linked to one problem. */
export const ProblemDiscussions: React.FC<{ problem: Problem }> = ({ problem }) => {
    const navigate = useNavigate();
    const signedIn = useAuthStore((state) => state.isAuthenticated && !state.isGuest);
    const mustConfirm = useAuthStore((state) => Boolean(state.user?.needsEmailVerification));
    const [threads, setThreads] = useState<Discussion[] | null>(null);
    const [total, setTotal] = useState(0);
    const [failed, setFailed] = useState(false);
    const [asking, setAsking] = useState(false);
    const locked = Boolean(problem.liveContest);

    const load = useCallback(async () => {
        setFailed(false);
        try {
            const { data } = await api.getDiscussions({ problemId: problem.id, limit: LIMIT });
            setThreads(data.discussions);
            setTotal(data.pagination.total);
        } catch {
            setFailed(true);
        }
    }, [problem.id]);

    useEffect(() => { if (!locked) load(); }, [load, locked]);

    if (locked) {
        return (
            <p className="py-12 text-center text-sm text-gray-400">
                <Lock size={28} className="mx-auto mb-3" />
                This problem is part of a live contest. Its discussions open when the contest ends.
            </p>
        );
    }

    return (
        <div className="pb-10 space-y-3">
            {!signedIn ? (
                <SignInPrompt>Sign in to ask about this problem.</SignInPrompt>
            ) : asking && mustConfirm ? (
                <ConfirmEmailPrompt action="ask about this problem" />
            ) : (
                <button onClick={() => setAsking(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-black text-sm font-medium">
                    <Plus size={15} />Ask about this problem
                </button>
            )}

            {failed && <p className="py-8 text-center text-sm text-gray-400">Could not load the discussions. <button onClick={load} className="text-[#FFB22C] hover:underline">Try again</button></p>}
            {!failed && !threads && <Loader2 className="mx-auto my-8 animate-spin text-[#FFB22C]" />}
            {threads?.length === 0 && <p className="py-8 text-center text-sm text-gray-400">Nobody has asked about this problem yet.</p>}
            {threads?.map((thread) => (
                <Link key={thread.id} to={`/discuss/${thread.id}`} className="block px-4 py-3 rounded-lg bg-[#1a1d23] border border-[#2B303B] hover:border-[#FFB22C]/50">
                    <span className="block font-medium text-gray-100 [overflow-wrap:anywhere]">{thread.title}</span>
                    <span className="block mt-1 text-sm text-gray-400 line-clamp-2 [overflow-wrap:anywhere]">{toPlainText(thread.content)}</span>
                    <span className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                        <span>{thread.user.username}</span>
                        <span>{new Date(thread.createdAt).toLocaleDateString()}</span>
                        <span className="flex items-center gap-1"><MessageCircle size={12} />{thread._count?.comments ?? 0}</span>
                    </span>
                </Link>
            ))}
            {total > LIMIT && <p className="text-center text-sm text-gray-400">Showing the latest {LIMIT} of {total}. The rest are in <Link to="/discuss" className="text-[#FFB22C] hover:underline">Discuss</Link>.</p>}

            {asking && signedIn && !mustConfirm && (
                <CreateDiscussionModal
                    problem={problem}
                    onClose={() => setAsking(false)}
                    onSubmit={async (data) => {
                        try {
                            const { data: created } = await api.createDiscussion(data);
                            toast.success('Discussion posted');
                            navigate(`/discuss/${created.id}`);
                        } catch {
                            // the API client already shows the reason
                        }
                    }}
                />
            )}
        </div>
    );
};

export default ProblemDiscussions;
