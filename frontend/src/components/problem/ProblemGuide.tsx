import React, { useState } from 'react';
import { Lightbulb, Lock } from 'lucide-react';
import api from '@/services/api';
import { Problem } from '@/types';
import { FormattedText } from '@/components/FormattedText';
import { useAuthStore } from '@/store';
import SignInPrompt from './SignInPrompt';
import { MathText } from './MathText';

/** Hints that open one at a time, and the explained solution. */
export const ProblemGuide: React.FC<{ problem: Problem; solved: boolean }> = ({ problem, solved }) => {
    const signedIn = useAuthStore((state) => state.isAuthenticated && !state.isGuest);
    const [editorial, setEditorial] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const showSolution = async () => {
        setLoading(true);
        try {
            setEditorial(await api.getEditorial(problem.slug));
        } catch {
            // the API client already shows the reason
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6 pb-10 text-sm text-gray-300">
            {!!problem.hints?.length && (
                <section>
                    <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-3">Hints</h2>
                    <div className="space-y-2">
                        {problem.hints.map((hint, i) => (
                            <details key={i} className="rounded-lg border border-[#2B303B] bg-[#1a1d23]">
                                <summary className="px-4 py-3 cursor-pointer font-medium text-gray-200 hover:text-[#FFB22C]">
                                    <Lightbulb size={14} className="inline mr-2 text-[#FFB22C]" />Hint {i + 1}
                                </summary>
                                <p className="px-4 pb-3 leading-relaxed"><MathText text={hint} /></p>
                            </details>
                        ))}
                    </div>
                </section>
            )}

            {problem.hasEditorial && (
                <section>
                    <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-400 mb-3">Solution</h2>
                    {!signedIn ? (
                        <SignInPrompt>Sign in to see the solution.</SignInPrompt>
                    ) : editorial ? (
                        <FormattedText text={editorial} className="leading-relaxed" />
                    ) : (
                        <div className="rounded-lg border border-[#2B303B] bg-[#1a1d23] px-4 py-5 text-center">
                            {!solved && (
                                <p className="mb-3"><Lock size={14} className="inline mr-1.5 -mt-0.5" />You have not solved this problem yet. If you open the solution first, solving it will not raise your rating.</p>
                            )}
                            {solved && <p className="mb-3">You solved this one. Compare your approach with ours.</p>}
                            <button onClick={showSolution} disabled={loading} className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-black font-medium disabled:opacity-50">
                                {loading ? 'Loading...' : 'Show solution'}
                            </button>
                        </div>
                    )}
                </section>
            )}
        </div>
    );
};

export default ProblemGuide;
