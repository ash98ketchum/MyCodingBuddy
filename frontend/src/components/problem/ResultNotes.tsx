import React from 'react';
import { EyeOff, ServerCrash } from 'lucide-react';

export const JudgeErrorNote: React.FC<{ message?: string }> = ({ message }) => (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-5 py-4 font-sans">
        <ServerCrash size={24} className="text-sky-400 flex-shrink-0" />
        <div>
            <p className="text-base font-bold text-sky-300">The judge is having problems</p>
            <p className="mt-1 text-sm text-gray-300">{message || 'Your code was not judged. Please try again in a few minutes.'}</p>
        </div>
    </div>
);

export const HiddenCaseNote: React.FC<{ testCaseNumber: number }> = ({ testCaseNumber }) => (
    <p className="flex items-center gap-2 rounded-lg border border-[#2B303B] bg-[#15181E] px-4 py-3 text-xs text-gray-400 font-sans">
        <EyeOff size={14} className="flex-shrink-0" />
        Test case {testCaseNumber} is hidden, so its input and output are not shown.
    </p>
);
