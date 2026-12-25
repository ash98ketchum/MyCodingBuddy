import { Submission } from '@/types';

export const LANGUAGE_LABEL: Record<string, string> = {
  JAVASCRIPT: 'JavaScript', PYTHON: 'Python', JAVA: 'Java', CPP: 'C++', C: 'C',
};

const VERDICT_LABEL: Record<string, string> = {
  ACCEPTED: 'Accepted',
  WRONG_ANSWER: 'Wrong Answer',
  RUNTIME_ERROR: 'Runtime Error',
  COMPILATION_ERROR: 'Compile Error',
  TIME_LIMIT_EXCEEDED: 'Time Limit Exceeded',
  MEMORY_LIMIT_EXCEEDED: 'Memory Limit Exceeded',
  PENDING: 'Judging',
  QUEUED: 'Judging',
};

type Judged = Pick<Submission, 'verdict' | 'judgeError'>;
export const isPending = ({ verdict }: Judged) => verdict === 'PENDING' || verdict === 'QUEUED';
export const verdictLabel = (submission: Judged) =>
  submission.judgeError ? 'Not judged' : VERDICT_LABEL[submission.verdict] ?? submission.verdict;

export const formatTime = (ms: number) => `${Math.round(ms)} ms`;
export const formatMemory = (kb: number) => `${(kb / 1024).toFixed(1)} MB`;
/** Whole-number counters give "—" when nobody has submitted yet. */
export const acceptance = (problem: { acceptedCount: number; submissionCount: number }) =>
  problem.submissionCount > 0 ? `${((problem.acceptedCount / problem.submissionCount) * 100).toFixed(1)}%` : '—';
