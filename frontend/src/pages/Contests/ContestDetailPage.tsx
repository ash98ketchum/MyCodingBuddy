// frontend/src/pages/Contests/ContestDetailPage.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePageTitle } from '@/services/pageTitle';
import { ArrowLeft, Calendar, CalendarPlus, CheckCircle, CircleDot, Clock, Lock, Megaphone, Trophy, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Button } from '@/components/ui';
import { ConfirmEmailPrompt } from '@/components/ConfirmEmailPrompt';
import { useAuthStore } from '@/store';
import Countdown from '@/components/contest/Countdown';
import { ContestStatusBadge, EmptyState, ErrorState, ListSkeleton, SignInPrompt } from '@/components/contest/ContestStates';
import { formatDateTime, formatDuration, getProgress, problemLetter, usePolling } from '@/components/contest/contestUtils';
import RatedBadge from '@/components/contest/RatedBadge';
import { useContest } from '@/components/contest/useContest';
import { downloadCalendarEntry } from '@/services/calendar';
import { ContestAnnouncement, contestApi } from '@/services/contestApi';

const ContestDetailPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const { contest, mine, offset, error, signedIn, reload } = useContest(slug);
  usePageTitle(contest?.title);
  const mustConfirm = useAuthStore((state) => Boolean(state.user?.needsEmailVerification));
  const [announcements, setAnnouncements] = useState<ContestAnnouncement[]>([]);
  const [saving, setSaving] = useState(false);
  const contestId = contest?.id;

  const loadAnnouncements = useCallback(() => {
    if (contestId) contestApi.announcements(contestId).then(setAnnouncements).catch(() => undefined);
  }, [contestId]);

  useEffect(() => {
    setAnnouncements([]);
    loadAnnouncements();
  }, [loadAnnouncements]);

  usePolling(loadAnnouncements, 60_000, contest?.status === 'ACTIVE');

  const changeRegistration = async (action: 'register' | 'unregister') => {
    if (!contest) return;
    if (action === 'unregister' && !window.confirm('Cancel your registration? You can register again until the contest ends.')) return;
    setSaving(true);
    try {
      await contestApi[action](contest.id);
      toast.success(action === 'register' ? "You're registered!" : 'Registration cancelled');
    } catch {
      // the API client already shows the reason
    } finally {
      await reload();
      setSaving(false);
    }
  };

  if (!contest) {
    return (
      <div className="min-h-screen bg-background py-8">
        <div className="container-custom">
          {error === 'missing' && <ErrorState title="Contest not found" />}
          {error === 'failed' && <ErrorState title="Could not load this contest" onRetry={reload} />}
          {!error && <ListSkeleton />}
        </div>
      </div>
    );
  }

  const { status, problems, _count } = contest;
  const participant = mine?.participant;
  const open = status === 'UPCOMING' || status === 'ACTIVE';

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom">
        <Link to="/contests" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-accent mb-4">
          <ArrowLeft size={16} />All contests
        </Link>

        <div className="card p-6 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <ContestStatusBadge status={status} />
              <RatedBadge rated={contest.ratingChange} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold mb-3 break-words">{contest.title}</h1>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600">
              <span className="flex items-center gap-1"><Calendar size={14} />{formatDateTime(contest.startTime)}</span>
              <span className="flex items-center gap-1"><Clock size={14} />{formatDuration(contest.duration)}</span>
              <span className="flex items-center gap-1"><Users size={14} />{_count.participants} registered</span>
            </div>
            {open && !contest.ratingChange && (
              <p className="mt-3 text-sm text-gray-600">Your rank in this contest will not change your rating.</p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end gap-4 flex-shrink-0">
            {open && (
              <div className="lg:text-right">
                <div className="text-sm text-gray-500">{status === 'ACTIVE' ? 'Ends in' : 'Starts in'}</div>
                <Countdown
                  to={status === 'ACTIVE' ? contest.endTime : contest.startTime}
                  offset={offset}
                  onDone={reload}
                  className="text-3xl font-bold text-accent-700"
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {signedIn && open && mine && !mine.isRegistered && !mustConfirm && (
                <Button size="sm" loading={saving} onClick={() => changeRegistration('register')}>Register</Button>
              )}
              {status === 'UPCOMING' && mine?.isRegistered && !participant?.isBanned && (
                <Button size="sm" variant="ghost" loading={saving} onClick={() => changeRegistration('unregister')}>
                  Cancel registration
                </Button>
              )}
              {status === 'UPCOMING' && (
                <Button size="sm" variant="outline" icon={<CalendarPlus size={16} />} onClick={() => downloadCalendarEntry(contest)}>
                  Add to calendar
                </Button>
              )}
              {status !== 'UPCOMING' && status !== 'CANCELLED' && (
                <Link to={`/contests/${slug}/leaderboard`} className="btn btn-outline btn-sm">
                  <Trophy size={16} />Leaderboard
                </Link>
              )}
            </div>
          </div>
        </div>

        {!signedIn && open && (
          <div className="mb-6">
            <SignInPrompt>Sign in to register and submit solutions in this contest.</SignInPrompt>
          </div>
        )}

        {signedIn && open && mine && !mine.isRegistered && mustConfirm && (
          <div className="mb-6"><ConfirmEmailPrompt action="join this contest" /></div>
        )}

        {participant?.isBanned ? (
          <div className="card p-4 mb-6 bg-red-50 text-red-700">
            You have been removed from this contest. Reason: {participant.bannedReason}
          </div>
        ) : participant ? (
          <div className="card p-4 mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span className="flex items-center gap-2 font-medium text-green-700"><CheckCircle size={16} />You are registered</span>
            {status === 'UPCOMING' && (
              <span className="text-gray-700">{new Date(contest.startTime).getTime() - Date.now() > 60 * 60 * 1000 && "We'll remind you an hour before the start. "}
                You can cancel until the contest starts, without any effect on your rating.</span>
            )}
            {status !== 'UPCOMING' && (
              <>
                <span>Score <strong>{participant.score}</strong></span>
                <span>Solved <strong>{participant.problemsSolved}/{_count.problems}</strong></span>
                <span>Penalty <strong>{participant.penalty}</strong></span>
              </>
            )}
            {contest.finalized && participant.rank && <span>Rank <strong>#{participant.rank}</strong></span>}
            {contest.finalized && contest.ratingChange && participant.rank && (
              <span>Rating <strong>{participant.ratingChange > 0 && '+'}{participant.ratingChange}</strong></span>
            )}
          </div>
        ) : null}

        {status === 'ENDED' && !contest.finalized && (
          <div className="card p-4 mb-6 text-sm text-gray-700">
            The contest is over. Final ranks appear once the last submissions have been judged.
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6 min-w-0">
            {contest.description && (
              <section className="card p-6">
                <h2 className="text-xl font-bold mb-3">About</h2>
                <p className="text-gray-700 whitespace-pre-wrap break-words">{contest.description}</p>
              </section>
            )}

            <section>
              <h2 className="text-xl font-bold mb-3">Problems</h2>
              {status === 'UPCOMING' && (
                <EmptyState icon={Lock} title={`${_count.problems} problems`}>
                  They unlock when the contest starts.
                </EmptyState>
              )}
              {status === 'CANCELLED' && <EmptyState icon={Lock} title="This contest was cancelled" />}
              {(status === 'ACTIVE' || status === 'ENDED') && (
                <div className="space-y-3">
                  {problems.map((p, i) => {
                    const progress = getProgress(mine?.submissions ?? [], p.problemId);
                    const to = status === 'ACTIVE' ? `/contests/${slug}/problem/${p.order}` : `/problems/${p.problem.slug}`;
                    return (
                      <Link key={p.id} to={to} className="card-hover p-4 flex items-center gap-4 group">
                        <span className="w-9 h-9 rounded-lg bg-accent/10 text-accent-800 font-bold flex items-center justify-center flex-shrink-0">
                          {problemLetter(i)}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block font-semibold truncate group-hover:text-accent transition-colors">
                            {p.problem.title}
                          </span>
                          <span className="flex items-center gap-2 mt-1 text-sm text-gray-600">
                            <Badge variant={p.problem.difficulty.toLowerCase() as 'easy' | 'medium' | 'hard'}>
                              {p.problem.difficulty}
                            </Badge>
                            {p.points} points
                          </span>
                        </span>
                        {progress === 'solved' && <CheckCircle className="text-success flex-shrink-0" size={22} aria-label="Solved" />}
                        {progress === 'attempted' && <CircleDot className="text-warning flex-shrink-0" size={22} aria-label="Attempted" />}
                      </Link>
                    );
                  })}
                  {status === 'ENDED' && (
                    <p className="text-sm text-gray-600">You can still practise these problems. Practice does not change contest results.</p>
                  )}
                </div>
              )}
            </section>
          </div>

          <aside className="space-y-6 min-w-0">
            <section className="card p-6">
              <h2 className="text-xl font-bold mb-3 flex items-center gap-2"><Megaphone size={20} className="text-accent" />Announcements</h2>
              {announcements.length === 0 ? (
                <p className="text-sm text-gray-600">Nothing yet.</p>
              ) : (
                <ul className="space-y-4">
                  {announcements.map((a) => (
                    <li key={a.id}>
                      <h3 className="font-semibold break-words">{a.title}</h3>
                      <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{a.message}</p>
                      <time className="text-xs text-gray-500">{formatDateTime(a.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card p-6 text-sm text-gray-700">
              <h2 className="text-xl font-bold text-gray-900 mb-3">Scoring</h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>Solve in the first quarter of the contest for a 10% bonus.</li>
                <li>Each wrong attempt before solving costs 5 points.</li>
                <li>Ties are broken by penalty: minutes to solve plus 10 per wrong attempt.</li>
                <li>Running the samples is free.</li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default ContestDetailPage;
