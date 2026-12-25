// frontend/src/pages/Contests/ContestProblemPage.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePageTitle } from '@/services/pageTitle';
import { ArrowLeft, CheckCircle, CircleDot, Clock, Loader2, Trophy } from 'lucide-react';
import toast from 'react-hot-toast';
import CodeEditor from '@/components/CodeEditor';
import JudgingOverlay from '@/components/problem/JudgingOverlay';
import { SubmissionList } from '@/components/problem/ProblemSubmissions';
import ProblemDescription from '@/components/problem/ProblemDescription';
import ResultPanel from '@/components/problem/ResultPanel';
import { ConfirmEmailPrompt } from '@/components/ConfirmEmailPrompt';
import { Button } from '@/components/ui';
import Countdown from '@/components/contest/Countdown';
import { EmptyState, ErrorState, SignInPrompt } from '@/components/contest/ContestStates';
import { getProgress, problemLetter } from '@/components/contest/contestUtils';
import { useContest } from '@/components/contest/useContest';
import { contestApi } from '@/services/contestApi';
import { CODE_TEMPLATES } from '@/components/problem/codeTemplates';
import { useAuthStore, useEditorStore, useProblemStore } from '@/store';
import { Problem, Submission } from '@/types';

const Centered: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-[calc(100vh-4rem)] bg-background py-10">
    <div className="container-custom max-w-3xl">{children}</div>
  </div>
);

const ContestProblemPage: React.FC = () => {
  const { slug = '', order } = useParams<{ slug: string; order: string }>();
  const { contest, mine, offset, error, signedIn, reload } = useContest(slug);
  const entry = contest?.problems.find((p) => p.order === Number(order));
  const problemSlug = entry?.problem.slug;
  usePageTitle(entry?.problem.title);
  const mustConfirm = useAuthStore((state) => Boolean(state.user?.needsEmailVerification));

  const [problem, setProblem] = useState<Problem | null>(null);
  const [problemFailed, setProblemFailed] = useState(false);
  const [judging, setJudging] = useState<'running' | 'submitting' | null>(null);
  const [result, setResult] = useState<Submission | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<'testcase' | 'result'>('testcase');
  const [leftTab, setLeftTab] = useState<'problem' | 'submissions'>('problem');
  const [registering, setRegistering] = useState(false);
  const activeRun = useRef(0);

  const { code, language } = useEditorStore();
  const { getCodeForKey, setCodeForKey, getLanguageFor, loadCode } = useProblemStore();
  const editingSlug = useRef<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // On a phone the result is below the editor
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [result]);

  const loadProblem = useCallback(async () => {
    if (!problemSlug) return;
    setProblemFailed(false);
    try {
      setProblem(await contestApi.problem(problemSlug));
    } catch {
      setProblemFailed(true);
    }
  }, [problemSlug]);

  useEffect(() => {
    setProblem(null);
    setResult(null);
    setNotice(null);
    setJudging(null);
    setPanelTab('testcase');
    setLeftTab('problem');
    loadProblem();
    return () => {
      activeRun.current++; // eslint-disable-line react-hooks/exhaustive-deps -- a counter, not a DOM node
    };
  }, [loadProblem]);

  // The editor store is shared by every problem, so only save once it holds this problem's code
  useEffect(() => {
    if (!problemSlug) return;
    const lang = getLanguageFor(problemSlug);
    useEditorStore.setState({ language: lang, code: getCodeForKey(`${problemSlug}:${lang}`) || CODE_TEMPLATES[lang] });
    editingSlug.current = problemSlug;
    return () => {
      editingSlug.current = null;
    };
  }, [problemSlug]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (code && problemSlug && editingSlug.current === problemSlug) {
      setCodeForKey(`${problemSlug}:${language}`, code);
    }
  }, [code, language]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (mode: 'running' | 'submitting', customInput?: string) => {
    if (!contest || !entry || judging) return;
    const run = ++activeRun.current;
    const isStale = () => run !== activeRun.current;

    setJudging(mode);
    setResult(null);
    setNotice(null);
    setPanelTab('result');
    try {
      const { submissionId } = await contestApi.submit({
        contestId: contest.id,
        problemId: entry.problemId,
        code,
        language,
        sampleOnly: mode === 'running',
        customInput,
      });
      const verdict = await contestApi.waitForVerdict(submissionId, isStale);
      if (isStale()) return;
      setResult(verdict);
      if (!verdict) {
        toast('Judging is taking longer than usual. Your submission still counts once it finishes.');
      } else if (verdict.judgeError) {
        setNotice(`${verdict.errorMessage} This attempt does not count.`);
      } else if (mode === 'submitting') {
        if (verdict.verdict === 'ACCEPTED') toast.success('Accepted!');
        else toast.error(verdict.verdict.replace(/_/g, ' '));
      }
    } catch (err: any) {
      // the API client shows a generic message for server errors and the real one for the rest
      if (!isStale() && err?.response?.status >= 500) setNotice(err.response.data?.message ?? null);
    } finally {
      if (!isStale()) setJudging(null);
      if (mode === 'submitting') reload();
    }
  };

  const register = async () => {
    if (!contest) return;
    setRegistering(true);
    try {
      await contestApi.register(contest.id);
      toast.success("You're registered!");
    } catch {
      // the API client already shows the reason
    } finally {
      await reload();
      setRegistering(false);
    }
  };

  if (!contest) {
    if (error === 'missing') return <Centered><ErrorState title="Contest not found" /></Centered>;
    if (error) return <Centered><ErrorState title="Could not load this contest" onRetry={reload} /></Centered>;
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] bg-[#0F1115]">
        <Loader2 className="w-10 h-10 animate-spin text-accent" />
      </div>
    );
  }

  const contestLink = (
    <Link to={`/contests/${slug}`} className="text-accent-700 hover:underline">Go to the contest page</Link>
  );

  if (contest.status === 'CANCELLED') {
    return <Centered><EmptyState icon={Clock} title="This contest was cancelled">{contestLink}</EmptyState></Centered>;
  }
  if (contest.status === 'UPCOMING') {
    return (
      <Centered>
        <EmptyState icon={Clock} title="This contest has not started yet">
          <p className="mb-2">
            Starts in <Countdown to={contest.startTime} offset={offset} onDone={reload} className="font-semibold" />
          </p>
          {contestLink}
        </EmptyState>
      </Centered>
    );
  }
  if (!entry) {
    return <Centered><EmptyState icon={Clock} title="Problem not found">{contestLink}</EmptyState></Centered>;
  }

  const ended = contest.status === 'ENDED';
  const attempts = (mine?.submissions ?? []).filter((s) => s.problemId === entry.problemId);
  const canSubmit = !ended && !!mine?.isRegistered && !mine.participant?.isBanned;

  return (
    <div className="flex flex-col bg-[#0F1115] lg:h-[calc(100vh-4rem)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 bg-[#15181E] border-b border-[#2B303B] flex-shrink-0">
        <Link to={`/contests/${slug}`} className="flex items-center gap-2 text-sm text-gray-300 hover:text-white min-w-0">
          <ArrowLeft size={15} className="flex-shrink-0" />
          <span className="truncate max-w-[12rem] sm:max-w-xs">{contest.title}</span>
        </Link>

        <nav aria-label="Contest problems" className="flex flex-wrap gap-1">
          {contest.problems.map((p, i) => {
            const progress = getProgress(mine?.submissions ?? [], p.problemId);
            const current = p.order === entry.order;
            return (
              <Link
                key={p.id}
                to={`/contests/${slug}/problem/${p.order}`}
                title={p.problem.title}
                aria-current={current ? 'page' : undefined}
                className={`flex items-center gap-1 px-3 py-1 rounded-lg text-sm font-semibold transition-colors ${current ? 'bg-accent text-black' : 'bg-[#1E2229] text-gray-300 hover:bg-[#2B303B]'}`}
              >
                {problemLetter(i)}
                {progress === 'solved' && <CheckCircle size={13} className={current ? '' : 'text-emerald-400'} aria-label="Solved" />}
                {progress === 'attempted' && <CircleDot size={13} className={current ? '' : 'text-amber-400'} aria-label="Attempted" />}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-4 ml-auto text-sm text-gray-300">
          <Link to={`/contests/${slug}/leaderboard`} className="flex items-center gap-1 hover:text-white">
            <Trophy size={15} /><span className="hidden sm:inline">Leaderboard</span>
          </Link>
          <span className="flex items-center gap-1 font-semibold">
            <Clock size={15} className="text-accent" />
            {ended ? 'Ended' : <Countdown to={contest.endTime} offset={offset} onDone={reload} />}
          </span>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row lg:min-h-0">
        <div className="lg:w-[42%] lg:overflow-y-auto bg-[#15181E] px-5 pt-5 border-b lg:border-b-0 lg:border-r border-[#2B303B]">
          {attempts.length > 0 && (
            <div className="flex gap-5 mb-4 border-b border-[#2B303B] text-sm font-medium">
              {([['problem', 'Problem'], ['submissions', `My submissions (${attempts.length})`]] as const).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setLeftTab(id)}
                  aria-pressed={leftTab === id}
                  className={`pb-2 border-b-2 ${leftTab === id ? 'border-accent text-accent' : 'border-transparent text-gray-300 hover:text-white'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {leftTab === 'submissions' && attempts.length > 0 ? (
            <SubmissionList
              submissions={attempts}
              onRefresh={reload}
              onLoadCode={(subCode, subLanguage) => {
                if (!loadCode(entry.problem.slug, subCode, subLanguage)) return;
                useEditorStore.setState({ code: subCode, language: subLanguage });
                toast.success('Code loaded from submission');
              }}
            />
          ) : (
            <>
              <p className="text-xs font-semibold text-accent mb-2">{entry.points} points</p>
              {problem && <ProblemDescription problem={problem} />}
            </>
          )}
          {!problem && !problemFailed && <Loader2 className="mx-auto my-12 animate-spin text-accent" />}
          {problemFailed && (
            <div className="py-12 text-center text-gray-300">
              <p className="mb-3">Could not load the problem.</p>
              <Button size="sm" variant="outline" onClick={loadProblem}>Try again</Button>
            </div>
          )}
        </div>

        <div className="flex-1 flex flex-col min-w-0 lg:min-h-0">
          {canSubmit ? (
            <>
              <div className="relative h-[60vh] lg:h-auto lg:flex-1 lg:min-h-0">
                <CodeEditor
                  problemSlug={problemSlug}
                  onSubmit={() => send('submitting')}
                  onRun={() => send('running')}
                  isSubmitting={judging === 'submitting'}
                  isRunning={judging === 'running'}
                />
                <JudgingOverlay visible={!!judging} mode={judging ?? 'running'} />
              </div>
              {notice && (
                <p role="alert" className="px-4 py-2 text-sm text-amber-200 bg-amber-900/40 border-t border-amber-700/50">{notice}</p>
              )}
              <div ref={resultRef} className="h-72 flex-shrink-0">
                {problem && (
                  <ResultPanel
                    key={problem.id}
                    result={result}
                    isRunning={judging === 'running'}
                    isSubmitting={judging === 'submitting'}
                    sampleInput={problem.sampleInput}
                    onRun={(customInput) => send('running', customInput)}
                    active={panelTab}
                    onTabChange={setPanelTab}
                    totalTestCases={problem.testCases?.length ?? 0}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="p-6">
              {ended ? (
                <EmptyState icon={Clock} title="This contest has ended">
                  <p className="mb-3">Your code is saved. You can keep working on this problem as practice.</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link to={`/problems/${entry.problem.slug}`} className="btn btn-primary btn-sm">Practise this problem</Link>
                    <Link to={`/contests/${slug}/leaderboard`} className="btn btn-outline btn-sm">See results</Link>
                  </div>
                </EmptyState>
              ) : !signedIn ? (
                <SignInPrompt>Sign in and register to submit a solution.</SignInPrompt>
              ) : mine?.participant?.isBanned ? (
                <EmptyState icon={Clock} title="You have been removed from this contest">
                  Reason: {mine.participant.bannedReason}
                </EmptyState>
              ) : mustConfirm ? (
                <ConfirmEmailPrompt action="join this contest" />
              ) : (
                <EmptyState icon={Trophy} title="Register to submit">
                  <p className="mb-3">You can still join while the contest is running.</p>
                  <Button size="sm" loading={registering} onClick={register}>Register</Button>
                </EmptyState>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContestProblemPage;
