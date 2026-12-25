import React from 'react';
import { Loader2 } from 'lucide-react';

interface Props {
    visible: boolean;
    mode: 'running' | 'submitting';
}

/** A small note while judging. The code stays readable, and typing is kept but not part of the running attempt. */
export const JudgingOverlay: React.FC<Props> = ({ visible, mode }) =>
    visible ? (
        <div
            role="status"
            className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-[#1E2229] border border-[#FFB22C]/50 shadow-xl text-sm whitespace-nowrap"
        >
            <Loader2 size={16} className="animate-spin text-[#FFB22C]" />
            <span className="font-semibold text-[#FFB22C]">{mode === 'submitting' ? 'Judging…' : 'Running…'}</span>
            <span className="hidden sm:inline text-gray-400">You can keep editing</span>
        </div>
    ) : null;

export default JudgingOverlay;
