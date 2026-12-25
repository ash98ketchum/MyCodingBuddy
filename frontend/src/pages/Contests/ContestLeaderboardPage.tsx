// frontend/src/pages/Contests/ContestLeaderboardPage.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Button } from '@/components/ui';
import Countdown from '@/components/contest/Countdown';
import { ContestStatusBadge, EmptyState, ErrorState, ListSkeleton } from '@/components/contest/ContestStates';
import { problemLetter, usePolling } from '@/components/contest/contestUtils';
import { useContest } from '@/components/contest/useContest';
import { ContestLeaderboard, contestApi, LeaderboardRow } from '@/services/contestApi';
import { useAuthStore } from '@/store';
import { usePageTitle } from '@/services/pageTitle';
import { UserLink } from '@/components/UserLink';

const REFRESH_MS = 15_000;
const PAGE_SIZE = 100;

const ProblemCell: React.FC<{ result?: LeaderboardRow['problemStatus'][string] }> = ({ result }) => {
  if (!result || result.attempts === 0) return <span className="text-gray-300">–</span>;
  const wrong = result.solved ? result.attempts - 1 : result.attempts;
  return (
    <span className={`inline-block min-w-[3rem] whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${result.solved ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
      {result.solved ? `${result.time}m` : 'Tried'}
      {wrong > 0 && <span className="block font-normal">{wrong} wrong</span>}
    </span>
  );
};

const ContestLeaderboardPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const userId = useAuthStore((s) => s.user?.id);
  const { contest, offset, error, reload } = useContest(slug);
  const [board, setBoard] = useState<ContestLeaderboard | null>(null);
  const [failed, setFailed] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const contestId = contest?.id;
  usePageTitle(contest ? `Standings: ${contest.title}` : undefined);

  const loadBoard = useCallback(async () => {
    if (!contestId) return;
    try {
      setBoard(await contestApi.leaderboard(contestId));
      setUpdatedAt(new Date());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [contestId]);

  useEffect(() => setBoard(null), [contestId]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard, contest?.finalized]);

  const live = contest?.status === 'ACTIVE' || (contest?.status === 'ENDED' && !contest.finalized);
  usePolling(loadBoard, REFRESH_MS, live);

  const showRating = !!contest?.finalized && contest.ratingChange;

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom">
        <Link to={`/contests/${slug}`} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-accent mb-4">
          <ArrowLeft size={16} />Back to contest
        </Link>

        {contest && (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div className="min-w-0">
              <div className="flex items-center gap-3 mb-2">
                <Trophy className="text-accent flex-shrink-0" size={28} />
                <h1 className="text-2xl sm:text-3xl font-bold break-words">{contest.title}</h1>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                <ContestStatusBadge status={contest.status} />
                {contest.status === 'ACTIVE' && (
                  <span>Ends in <Countdown to={contest.endTime} offset={offset} onDone={reload} className="font-semibold" /></span>
                )}
                {contest.status === 'ENDED' && <span>{contest.finalized ? 'Final results' : 'Results are being finalized'}</span>}
              </div>
            </div>
            {updatedAt && (
              <p className="text-xs text-gray-500">
                Updated {updatedAt.toLocaleTimeString()}{live && ', refreshes every 15 seconds'}
              </p>
            )}
          </div>
        )}

        {failed && board && (
          <p className="card p-3 mb-4 text-sm text-red-700">Could not refresh. Showing the last known standings.</p>
        )}

        {error === 'missing' && !contest && <ErrorState title="Contest not found" />}
        {((error === 'failed' && !contest) || (failed && !board)) && (
          <ErrorState title="Could not load the leaderboard" onRetry={contest ? loadBoard : reload} />
        )}
        {!board && !failed && !(error && !contest) && <ListSkeleton rows={6} />}

        {board && board.rows.length === 0 && (
          <EmptyState icon={Trophy} title="Nobody has registered yet">Be the first to join this contest.</EmptyState>
        )}

        {board && board.rows.length > 0 && (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  <tr>
                    <th className="px-3 sm:px-4 py-3 text-left">Rank</th>
                    <th className="px-3 sm:px-4 py-3 text-left">User</th>
                    <th className="px-3 sm:px-4 py-3 text-right">Score</th>
                    <th className="hidden md:table-cell px-3 sm:px-4 py-3 text-right">Penalty</th>
                    {board.problems.map((p, i) => (
                      <th key={p.id} className="hidden md:table-cell px-2 py-3 text-center" title={`${p.title} (${p.points} points)`}>
                        {problemLetter(i)}
                      </th>
                    ))}
                    {showRating && <th className="px-3 sm:px-4 py-3 text-right">Rating</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {board.rows.slice(0, visible).map((row) => (
                    <tr key={row.user.id} className={row.user.id === userId ? 'bg-accent/10' : 'hover:bg-gray-50'}>
                      <td className="px-3 sm:px-4 py-3 font-bold text-accent-700">{row.rank ? `#${row.rank}` : '–'}</td>
                      <td className="px-3 sm:px-4 py-3 max-w-[12rem] sm:max-w-xs">
                        <div className="font-semibold text-gray-900 truncate">
                          <UserLink username={row.user.username} />{row.user.id === userId && ' (you)'}
                        </div>
                        {/* A phone has no room for the penalty and problem columns */}
                        <div className="md:hidden mt-1 flex flex-wrap items-center gap-1 text-xs text-gray-600">
                          <span className="mr-1">Penalty {row.penalty}</span>
                          {board.problems.map((p, i) => {
                            const result = row.problemStatus[p.id];
                            if (!result?.attempts) return null;
                            return (
                              <span key={p.id} className={`rounded px-1.5 py-0.5 font-semibold ${result.solved ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                {problemLetter(i)} {result.solved ? `${result.time}m` : 'tried'}
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-right font-bold">{row.score}</td>
                      <td className="hidden md:table-cell px-3 sm:px-4 py-3 text-right text-gray-600">{row.penalty}</td>
                      {board.problems.map((p) => (
                        <td key={p.id} className="hidden md:table-cell px-2 py-3 text-center"><ProblemCell result={row.problemStatus[p.id]} /></td>
                      ))}
                      {showRating && (
                        <td className={`px-3 sm:px-4 py-3 text-right font-semibold ${row.ratingChange > 0 ? 'text-green-700' : row.ratingChange < 0 ? 'text-red-700' : 'text-gray-500'}`}>
                          {row.rank ? `${row.ratingChange > 0 ? '+' : ''}${row.ratingChange}` : '–'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {board.rows.length > visible && (
              <div className="p-4 text-center">
                <Button size="sm" variant="ghost" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  Show more ({board.rows.length - visible} left)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContestLeaderboardPage;
