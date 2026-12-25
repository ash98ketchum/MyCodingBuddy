// frontend/src/components/contest/ProblemPicker.tsx
import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import { Badge, Input } from '@/components/ui';
import { adminContestApi } from '@/services/contestApi';
import { Problem } from '@/types';
import { problemLetter } from './contestUtils';

export interface PickedProblem {
  problemId: string;
  title: string;
  difficulty: Problem['difficulty'];
  points: number;
  isHidden: boolean;
}

const DEFAULT_POINTS = { EASY: 100, MEDIUM: 200, HARD: 300 };

export const HiddenBadge = () => <Badge className="bg-gray-800 text-white">Hidden</Badge>;

const DifficultyBadge: React.FC<{ difficulty: Problem['difficulty'] }> = ({ difficulty }) => (
  <Badge variant={difficulty.toLowerCase() as 'easy' | 'medium' | 'hard'}>{difficulty}</Badge>
);

interface Props {
  value: PickedProblem[];
  onChange: (problems: PickedProblem[]) => void;
}

const ProblemPicker: React.FC<Props> = ({ value, onChange }) => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Problem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    const id = setTimeout(async () => {
      try {
        const { problems } = await adminContestApi.searchProblems(search.trim());
        if (cancelled) return;
        setResults(problems);
        setState('ready');
      } catch {
        if (!cancelled) setState('failed');
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [search]);

  const move = (index: number, step: number) => {
    const next = [...value];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };

  const available = results.filter((p) => !value.some((v) => v.problemId === p.id));

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="min-w-0">
        <Input
          type="search"
          aria-label="Search problems"
          placeholder="Search problems..."
          leftIcon={<Search size={18} />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        />
        <ul className="mt-2 h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
          {state !== 'ready' && (
            <li className="p-4 text-sm text-gray-500">{state === 'loading' ? 'Loading...' : 'Could not load problems'}</li>
          )}
          {state === 'ready' && available.length === 0 && <li className="p-4 text-sm text-gray-500">No problems to add</li>}
          {state === 'ready' &&
            available.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full flex items-center gap-2 p-3 text-left text-sm hover:bg-gray-50"
                  onClick={() =>
                    onChange([...value, { problemId: p.id, title: p.title, difficulty: p.difficulty, points: DEFAULT_POINTS[p.difficulty], isHidden: !!p.isHidden }])
                  }
                >
                  <Plus size={16} className="text-accent flex-shrink-0" />
                  <span className="flex-1 truncate">{p.title}</span>
                  {p.isHidden && <HiddenBadge />}
                  <DifficultyBadge difficulty={p.difficulty} />
                </button>
              </li>
            ))}
        </ul>
      </div>

      <ul className="min-w-0 space-y-2">
        {value.length === 0 && (
          <li className="p-4 text-sm text-gray-500 border border-dashed border-gray-300 rounded-lg">
            Pick at least one problem from the list.
          </li>
        )}
        {value.map((p, i) => (
          <li key={p.problemId} className="flex items-center gap-2 p-2 border border-gray-200 rounded-lg text-sm">
            <span className="w-6 text-center font-bold text-accent-700">{problemLetter(i)}</span>
            <span className="flex-1 min-w-0 truncate" title={p.title}>{p.title}</span>
            {p.isHidden && <HiddenBadge />}
            <input
              type="number"
              min={1}
              max={10000}
              required
              aria-label={`Points for ${p.title}`}
              value={p.points || ''}
              onChange={(e) => onChange(value.map((v, j) => (j === i ? { ...v, points: Number(e.target.value) } : v)))}
              className="w-20 px-2 py-1 border border-gray-200 rounded-md"
            />
            <button type="button" aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => move(i, -1)} className="p-1 disabled:opacity-30">
              <ArrowUp size={16} />
            </button>
            <button type="button" aria-label={`Move ${p.title} down`} disabled={i === value.length - 1} onClick={() => move(i, 1)} className="p-1 disabled:opacity-30">
              <ArrowDown size={16} />
            </button>
            <button type="button" aria-label={`Remove ${p.title}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="p-1 text-red-600">
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ProblemPicker;
