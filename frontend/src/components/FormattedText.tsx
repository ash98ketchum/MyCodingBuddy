import React from 'react';
import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';

const INLINE = /(`[^`\n]+`|https?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]*_]|\*\*[^\s*](?:[^\n]*?[^\s*])?\*\*|\*[^\s*](?:[^*\n]*[^\s*])?\*|_[^\s_](?:[^_\n]*[^\s_])?_)/g;
const LIST_ITEM = /^\s*(?:[-*]|(\d+)\.)\s+(.*)$/;

const Inline: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(INLINE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith('`')) {
          return <code key={i} className="px-1 py-0.5 rounded bg-gray-100 text-gray-900 font-mono text-[0.9em]">{part.slice(1, -1)}</code>;
        }
        if (part.startsWith('http')) {
          return <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="text-accent-600 underline">{part}</a>;
        }
        // Stars and underscores inside a word belong to it, as in 2*n*m or my_long_name
        if (/\w$/.test(parts[i - 1]) || /^\w/.test(parts[i + 1])) return part;
        return part.startsWith('**')
          ? <strong key={i}><Inline text={part.slice(2, -2)} /></strong>
          : <em key={i}><Inline text={part.slice(1, -1)} /></em>;
      })}
    </>
  );
};

const CodeBlock: React.FC<{ code: string }> = ({ code }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Code copied');
    } catch {
      toast.error('Your browser did not allow copying');
    }
  };
  return (
    <div className="relative my-3">
      <pre className="p-4 pr-12 rounded-lg bg-[#0F1115] text-gray-200 text-sm font-mono overflow-x-auto whitespace-pre">{code}</pre>
      <button type="button" onClick={copy} title="Copy code" aria-label="Copy code" className="absolute top-2 right-2 p-2 rounded-lg bg-[#1E2229] text-gray-300 hover:text-white">
        <Copy size={14} />
      </button>
    </div>
  );
};

/** Paragraphs and lists. A list is a run of lines that start with "- ", "* " or "1. ". */
const Blocks: React.FC<{ text: string }> = ({ text }) => {
  const blocks: { type: 'p' | 'ul' | 'ol'; start?: number; lines: string[] }[] = [];
  for (const line of text.replace(/^\n+|\n+$/g, '').split('\n')) {
    const item = line.match(LIST_ITEM);
    const type = !item ? 'p' : item[1] ? 'ol' : 'ul';
    const last = blocks[blocks.length - 1];
    if (last?.type === type) last.lines.push(item ? item[2] : line);
    else blocks.push({ type, start: item?.[1] ? Number(item[1]) : undefined, lines: [item ? item[2] : line] });
  }

  return (
    <>
      {blocks.map(({ type: Tag, start, lines }, i) => {
        if (Tag === 'p') {
          const paragraph = lines.join('\n').replace(/^\n+|\n+$/g, '');
          return paragraph.trim() && <p key={i} className="my-2 whitespace-pre-wrap"><Inline text={paragraph} /></p>;
        }
        return (
          <Tag key={i} start={Tag === 'ol' ? start : undefined} className={`my-2 pl-6 ${Tag === 'ol' ? 'list-decimal' : 'list-disc'}`}>
            {lines.map((line, j) => <li key={j}><Inline text={line} /></li>)}
          </Tag>
        );
      })}
    </>
  );
};

/** User-written text with code blocks, `code`, **bold**, *italic*, lists and links. Everything else is shown as typed. */
export const FormattedText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => (
  <div className={`[overflow-wrap:anywhere] ${className}`}>
    {text.split(/```(?:[\w+#-]*\n)?([\s\S]*?)```/g).map((part, i) =>
      i % 2 === 1 ? (
        <CodeBlock key={i} code={part.replace(/\n$/, '')} />
      ) : (
        part.trim() && <Blocks key={i} text={part} />
      )
    )}
  </div>
);

export const FormattingHint: React.FC = () => (
  <p className="text-xs text-text-tertiary mt-1">
    Formatting: <code>**bold**</code>, <code>*italic*</code>, <code>`code`</code>, <code>- list item</code>, and <code>```</code> on the lines before and after a block of code.
  </p>
);
