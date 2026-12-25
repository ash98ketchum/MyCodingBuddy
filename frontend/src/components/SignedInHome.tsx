import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, Lightbulb, Play, Trophy } from 'lucide-react';
import api from '@/services/api';
import { contestApi, ContestSummary } from '@/services/contestApi';
import { byDifficulty } from '@/services/useProgress';
import { useAuthStore } from '@/store';
import { Problem, Submission } from '@/types';
import Countdown from './contest/Countdown';
import { formatDateTime } from './contest/contestUtils';
import { Badge, LoadError, Skeleton } from './ui';

interface Overview {
  streak: number;
  solvedToday: boolean;
  solved: number;
  total: number;
  unfinished?: Problem;
  suggested?: Problem;
}

const loadOverview = async (): Promise<Overview> => {
  const [profile, problems, progress, recent] = await Promise.all([
    api.getProfile(),
    api.getAllProblems(),
    api.getProgress(),
    api.getUserSubmissions({ limit: 50 }),
  ]);
  const submissions: Submission[] = recent.data.submissions;
  const today = new Date().toISOString().slice(0, 10);
  const attempted = new Set(progress.attempted);
  const done = new Set([...progress.solved, ...progress.attempted]);
  const latest = submissions.find((s) => attempted.has(s.problemId));

  return {
    streak: profile.data.streak,
    solvedToday: submissions.some((s) => s.verdict === 'ACCEPTED' && s.createdAt.startsWith(today)),
    solved: progress.solved.length,
    total: problems.length,
    unfinished: problems.find((p) => p.id === latest?.problemId),
    suggested: [...problems].sort(byDifficulty).find((p) => !done.has(p.id)),
  };
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** The running contests and the next one. Next to running ones, the next only shows if it matters now. */
const loadContests = async (): Promise<ContestSummary[]> => {
  const [active, upcoming] = await Promise.all([
    contestApi.list({ status: 'ACTIVE', limit: 3 }),
    contestApi.list({ status: 'UPCOMING', limit: 1 }),
  ]);
  const next = upcoming.data.filter(
    (c) => active.data.length === 0 || c.isRegistered || new Date(c.startTime).getTime() - Date.now() < DAY_MS
  );
  return [...active.data, ...next];
};

const Tile: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <section className="card p-6 flex flex-col gap-2">
    <h2 className="flex items-center gap-2 text-sm font-semibold text-text-secondary">{icon}{label}</h2>
    {children}
  </section>
);

const ProblemLink: React.FC<{ problem: Problem; action: string }> = ({ problem, action }) => (
  <>
    <p className="text-xl font-bold">{problem.title}</p>
    <div><Badge variant={problem.difficulty.toLowerCase() as 'easy' | 'medium' | 'hard'}>{problem.difficulty}</Badge></div>
    <Link to={`/problems/${problem.slug}`} className="btn btn-primary btn-sm self-start mt-auto">{action}<ArrowRight size={16} /></Link>
  </>
);

export const SignedInHome: React.FC = () => {
  const username = useAuthStore((s) => s.user?.username);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [contests, setContests] = useState<ContestSummary[] | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    loadOverview().then(setOverview, () => setFailed(true));
    loadContests().then(setContests, () => {}); // the page works without them
  }, []);

  useEffect(load, [load]);

  return (
    <section className="container-custom py-10">
      <h1 className="text-3xl sm:text-4xl font-bold mb-2 [overflow-wrap:anywhere]">Welcome back, {username}</h1>
      <p className="text-text-secondary text-lg mb-8">
        {overview ? `You have solved ${overview.solved} of ${overview.total} problems.` : failed ? 'Your solved problems are safe. We just cannot show them right now.' : 'Loading your progress...'}
      </p>

      {failed && <div className="card mb-5"><LoadError compact title="Could not load your progress" onRetry={load} /></div>}

      <div className="grid md:grid-cols-2 gap-5">
        {!overview && !failed && [0, 1, 2].map((i) => <Skeleton key={i} variant="rectangular" className="h-44 w-full" />)}
        {overview && (
          <>
            <Tile icon={<Play size={16} />} label="Continue where you left off">
              {overview.unfinished
                ? <ProblemLink problem={overview.unfinished} action="Continue" />
                : <p className="text-text-secondary">Nothing unfinished. Problems you have tried but not solved appear here.</p>}
            </Tile>
            <Tile icon={<Lightbulb size={16} />} label="Suggested for you">
              {overview.suggested
                ? <ProblemLink problem={overview.suggested} action="Start" />
                : <p className="text-text-secondary">You have tried every problem. Well done!</p>}
            </Tile>
            <Tile icon={<Flame size={16} />} label="Streak">
              <p className="text-3xl font-bold">{overview.streak} {overview.streak === 1 ? 'day' : 'days'}</p>
              <p className="text-text-secondary">
                {overview.solvedToday
                  ? "You solved a problem today. Come back tomorrow to keep it going."
                  : overview.streak > 0 ? 'Solve a problem today to keep it going.' : 'Solve a problem today to start one.'}
              </p>
              <p className="text-xs text-text-tertiary">Days change at midnight UTC.</p>
            </Tile>
          </>
        )}
        {contests?.map((contest) => (
          <Tile key={contest.id} icon={<Trophy size={16} />} label={contest.status === 'ACTIVE' ? 'Contest running now' : 'Next contest'}>
            <p className="text-xl font-bold [overflow-wrap:anywhere]">{contest.title}</p>
            <p className="text-text-secondary">
              {contest.status === 'ACTIVE' ? 'Ends in ' : `${formatDateTime(contest.startTime)}, in `}
              <Countdown to={contest.status === 'ACTIVE' ? contest.endTime : contest.startTime} className="font-semibold" />
            </p>
            {contest.isRegistered && <p className="text-sm font-medium text-green-700">You are registered</p>}
            <Link to={`/contests/${contest.slug}`} className="btn btn-outline btn-sm self-start mt-auto">Open contest<ArrowRight size={16} /></Link>
          </Tile>
        ))}
        {contests?.length === 0 && (
          <Tile icon={<Trophy size={16} />} label="Next contest">
            <p className="text-text-secondary">No contest is planned right now. <Link to="/contests" className="text-accent-600 underline">See past contests</Link></p>
          </Tile>
        )}
      </div>

      <div className="flex flex-wrap gap-3 mt-8">
        <Link to="/problems" className="btn btn-secondary btn-sm">All problems</Link>
        <Link to="/problems?status=saved" className="btn btn-secondary btn-sm">Saved for later</Link>
        <Link to="/profile" className="btn btn-secondary btn-sm">Your profile</Link>
      </div>
    </section>
  );
};
