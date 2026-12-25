import React from 'react';

// `code`, or a sub- or superscript right after a letter, number or bracket: a_i, l_{i+1}, 10^5, (-1)^n
const TOKEN = /(`[^`\n]+`|[A-Za-z0-9)\]][_^](?:\{[^{}\n]+\}|-?\d+|[A-Za-z](?![A-Za-z])))/g;

/** A problem statement with its indices and powers shown as small numbers and letters. */
export const MathText: React.FC<{ text: string }> = ({ text }) => (
    <>
        {text.split(TOKEN).map((part, i) => {
            if (i % 2 === 0) return part;
            if (part.startsWith('`')) return <code key={i} className="font-mono text-[#FFB22C]">{part.slice(1, -1)}</code>;
            const Script = part[1] === '_' ? 'sub' : 'sup';
            return <React.Fragment key={i}>{part[0]}<Script>{part.slice(2).replace(/[{}]/g, '')}</Script></React.Fragment>;
        })}
    </>
);
