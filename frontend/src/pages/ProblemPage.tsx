// frontend/src/pages/ProblemPage.tsx
//
// LeetCode-grade problem workspace.
// Left panel (tabbed): Description | Submissions | Results
// Right panel:  CodeEditor (Monaco) + sliding bottom ResultPanel
// Centre: draggable resize handle

import React, { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Loader2, ArrowLeft, ArrowRight, Bookmark, ChevronRight, Trophy } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import api from '@/services/api';
import { nextUnsolved, problemListPath, useProgress } from '@/services/useProgress';
import { acceptance } from '@/services/verdicts';
import { usePageTitle } from '@/services/pageTitle';
import { waitForVerdict } from '@/services/submissionWatcher';
import { LeftTab, useAuthStore, useProblemStore, useEditorStore } from '@/store';
import { Problem, Language } from '@/types';
import CodeEditor from '@/components/CodeEditor';
import JudgingOverlay from '@/components/problem/JudgingOverlay';
import ResultPanel from '@/components/problem/ResultPanel';
import SignInPrompt from '@/components/problem/SignInPrompt';
import { CODE_TEMPLATES } from '@/components/problem/codeTemplates';

// Lazy-load the heavy left-panel content
const ProblemDescription = lazy(() => import('@/components/problem/ProblemDescription'));
const ProblemSubmissions = lazy(() => import('@/components/problem/ProblemSubmissions'));
const ProblemGuide = lazy(() => import('@/components/problem/ProblemGuide'));
const ProblemDiscussions = lazy(() => import('@/components/problem/ProblemDiscussions'));
const VerdictResultPanel = lazy(() => import('@/components/problem/VerdictResultPanel'));

const TAB_CFG = [
  { id: 'description', label: 'Description' },
  { id: 'guide', label: 'Hints' },
  { id: 'discussion', label: 'Discussion' },
  { id: 'submissions', label: 'Submissions' },
  { id: 'results', label: 'Results' },
] as const;

const LazyLoader = () => (
  <div className="flex justify-center py-12">
    <Loader2 className="w-5 h-5 animate-spin text-[#FFB22C]" />
  </div>
);

// ── Page component ────────────────────────────────────────────────────────────
export const ProblemPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const signedIn = useAuthStore((state) => state.isAuthenticated && !state.isGuest);
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const [askToSignIn, setAskToSignIn] = useState(false);
  const { solved, bookmarked, reload: reloadProgress, toggleBookmark } = useProgress();
  const [next, setNext] = useState<Problem | null>(null);

  // Problem data
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  // Submission state
  const [judging, setJudging] = useState<'running' | 'submitting' | null>(null);
  const activeRun = useRef<AbortController | null>(null);

  // Bottom panel state (right side)
  const [bottomResultTab, setBottomResultTab] = useState<'testcase' | 'result'>('testcase');
  const [bottomOpen, setBottomOpen] = useState(false);

  // Persisted workspace state
  const {
    activeLeftTab, setActiveLeftTab,
    latestResult, setLatestResult,
    leftPanelWidth, setLeftPanelWidth,
    getCodeForKey, setCodeForKey, getLanguageFor, loadCode,
  } = useProblemStore();

  const { code, language } = useEditorStore();
  usePageTitle(problem?.title);

  // A run shows its result next to the editor, a submission in the Results tab
  const runResult = latestResult?.isSampleRun ? latestResult : null;
  const submissionResult = latestResult && !latestResult.isSampleRun ? latestResult : null;
  const leftPanelRef = useRef<HTMLDivElement>(null);
  const rightPanelRef = useRef<HTMLDivElement>(null);

  // On a phone the panels are stacked, so bring the one with the new result into view
  useEffect(() => {
    if (submissionResult) leftPanelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    else if (runResult) rightPanelRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [runResult, submissionResult]);

  // ── Load problem ────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    setProblem(null);
    setLatestResult(null);
    setNext(null);
    setActiveLeftTab('description');
    setJudging(null);

    api.getProblem(slug!)
      .then((res: any) => { if (!cancelled) setProblem(res.data); })
      .catch((error: any) => { if (!cancelled) setLoadFailed(error?.response?.status !== 404); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => {
      cancelled = true;
      activeRun.current?.abort();
    };
  }, [slug, setLatestResult, setActiveLeftTab]);

  // The editor store is shared by every problem, so load this problem's code before saving any
  useEffect(() => {
    const lang = getLanguageFor(slug!);
    useEditorStore.setState({ language: lang, code: getCodeForKey(`${slug}:${lang}`) || CODE_TEMPLATES[lang] });
  }, [slug, getCodeForKey, getLanguageFor]);

  useEffect(() => {
    const editor = useEditorStore.getState();
    setCodeForKey(`${slug}:${editor.language}`, editor.code);
  }, [code, language, slug, setCodeForKey]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const refreshProblem = useCallback(() => {
    api.getProblem(slug!)
      .then(({ data }: { data: Problem }) => setProblem((current) => (current?.id === data.id ? data : current)))
      .catch(() => {}); // the old data stays
  }, [slug]);

  // Submit, hints and discussions open again when the contest is over
  const contestEnd = problem?.liveContest?.endTime;
  useEffect(() => {
    if (!contestEnd) return;
    const wait = Math.max(new Date(contestEnd).getTime() - Date.now(), 0) + 2000;
    const timer = setTimeout(refreshProblem, Math.min(wait, 2 ** 31 - 1)); // the longest delay browsers support
    return () => clearTimeout(timer);
  }, [contestEnd, refreshProblem]);

  const suggestNext = async (current: Problem) => {
    try {
      const [problems, progress] = await Promise.all([api.getAllProblems(), api.getProgress()]);
      setNext(nextUnsolved(problems, new Set([...progress.solved, current.id]), current.id) ?? null);
    } catch {
      // the result is complete without a suggestion
    }
  };

  const judge = async (mode: 'running' | 'submitting', customInput?: string) => {
    if (!problem || judging) return;
    if (!signedIn) {
      setAskToSignIn(true);
      return;
    }

    const run = new AbortController();
    activeRun.current = run;
    setJudging(mode);
    setLatestResult(null);
    setBottomOpen(mode === 'running');
    setBottomResultTab(mode === 'running' ? 'result' : 'testcase');

    try {
      const res: any = await api.submitCode({
        problemId: problem.id,
        code,
        language,
        sampleOnly: mode === 'running',
        customInput,
      });
      const result = await waitForVerdict(res.data.submissionId, run.signal);
      if (run.signal.aborted) return;

      if (!result) {
        toast('Judging is taking longer than usual. Check the Submissions tab in a few minutes.');
        return;
      }
      setLatestResult(result);
      if (mode === 'submitting') {
        setActiveLeftTab('results');
        refreshProblem();
        reloadProgress();
        if (result.verdict === 'ACCEPTED') suggestNext(problem);
      }

      if (result.judgeError) toast.error('The judge is having problems. Your code was not judged.');
      else if (result.verdict !== 'ACCEPTED') toast.error(result.verdict.replace(/_/g, ' '));
      else if (mode === 'submitting') toast.success('🎉 Accepted!');
      else if (customInput === undefined) toast.success('All sample tests passed! 🎉');
    } catch (error: any) {
      // The API client already shows the reason. A contest may have started since the page was opened
      if (error?.response?.status === 403) refreshProblem();
    } finally {
      if (!run.signal.aborted) setJudging(null);
    }
  };

  const handleLoadCode = useCallback((subCode: string, subLang: Language) => {
    if (!loadCode(slug!, subCode, subLang)) return;
    useEditorStore.setState({ code: subCode, language: subLang });
    toast.success('Code loaded from submission');
  }, [slug, loadCode]);

  // ── Drag-resize ─────────────────────────────────────────────────────────────
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setLeftPanelWidth(Math.min(Math.max(pct, 25), 65));
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [setLeftPanelWidth]);

  // ── Loading state ────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-4rem)] bg-[#0F1115]">
        <Loader2 className="w-10 h-10 animate-spin text-[#FFB22C]" />
      </div>
    );
  }

  if (!problem) {
    return (
      <div className="flex flex-col items-center justify-center h-[calc(100vh-4rem)] bg-[#0F1115] gap-3">
        <p className="text-2xl font-bold text-white">{loadFailed ? 'Could not load this problem' : 'Problem not found'}</p>
        {loadFailed && (
          <button onClick={() => window.location.reload()} className="text-gray-300 hover:text-white text-sm">Try again</button>
        )}
        <button onClick={() => navigate(problemListPath())} className="text-[#FFB22C] hover:underline text-sm flex items-center gap-1">
          <ArrowLeft size={14} />Back to problems
        </button>
      </div>
    );
  }

  const hasGuide = Boolean(problem.hints?.length || problem.hasEditorial);
  const isHidden = (tab: LeftTab) => (tab === 'results' && !submissionResult) || (tab === 'guide' && !hasGuide);
  const leftTab: LeftTab = isHidden(activeLeftTab) ? 'description' : activeLeftTab;
  const isSaved = bookmarked.has(problem.id);
  const { liveContest } = problem;
  const contestPath = liveContest && `/contests/${liveContest.slug}/problem/${liveContest.order}`;

  const DIFFICULTY_COLOR: Record<string, string> = {
    EASY: 'text-emerald-400',
    MEDIUM: 'text-amber-400',
    HARD: 'text-rose-400',
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-[#0F1115] overflow-hidden">

      {/* ── Top nav bar ── */}
      <div className="h-11 flex items-center justify-between px-4 bg-[#15181E] border-b border-[#2B303B] flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate(problemListPath())}
            aria-label="Back to problems"
            className="p-1.5 hover:bg-[#2B303B] rounded-lg text-gray-400 hover:text-white transition-colors flex-shrink-0"
          >
            <ArrowLeft size={15} />
          </button>
          <ChevronRight size={13} className="text-gray-700 flex-shrink-0" />
          <span className="text-sm font-medium text-white truncate max-w-[300px]">{problem.title}</span>
          <span className={`text-xs font-bold hidden sm:block flex-shrink-0 ${DIFFICULTY_COLOR[problem.difficulty]}`}>
            {problem.difficulty}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500 flex-shrink-0">
          <span className="hidden md:block">
            {problem.submissionCount > 0 ? `${acceptance(problem)} accepted` : 'No submissions yet'}
          </span>
          {signedIn && (
            <button
              onClick={() => toggleBookmark(problem.id)}
              aria-pressed={isSaved}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-[#2B303B] ${isSaved ? 'text-[#FFB22C]' : 'text-gray-300'}`}
            >
              <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} />{isSaved ? 'Saved' : 'Save for later'}
            </button>
          )}
        </div>
      </div>

      {liveContest && contestPath && (
        <div role="note" className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 bg-amber-900/40 border-b border-amber-700/50 text-sm text-amber-100 flex-shrink-0">
          <Trophy size={15} className="text-[#FFB22C]" />
          <span>This problem is in the live contest <strong>{liveContest.title}</strong>. You can run your code here, but submissions only count there until it ends.</span>
          <Link to={contestPath} className="font-semibold text-[#FFB22C] hover:underline">Open it in the contest</Link>
        </div>
      )}

      {/* ── Main split-panel area ── */}
      <div ref={containerRef} className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">

        {/* LEFT PANEL */}
        <div
          ref={leftPanelRef}
          className="flex flex-col flex-shrink-0 w-full h-[55vh] lg:h-auto lg:w-[var(--left-width)] bg-[#15181E] overflow-hidden"
          style={{ '--left-width': `${leftPanelWidth}%` } as React.CSSProperties}
        >
          {/* Tab bar */}
          <div className="flex items-center border-b border-[#2B303B] bg-[#0F1115] px-2 flex-shrink-0 overflow-x-auto">
            {TAB_CFG.map(({ id, label }) => {
              if (isHidden(id)) return null;
              const active = leftTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveLeftTab(id)}
                  className={`relative px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-all ${active
                      ? 'text-[#FFB22C]'
                      : 'text-gray-400 hover:text-gray-200'
                    }`}
                >
                  {label}
                  {active && (
                    <motion.div
                      layoutId="left-tab-indicator"
                      className="absolute bottom-0 inset-x-0 h-0.5 bg-[#FFB22C] rounded-full"
                    />
                  )}
                  {/* Verdict badge on Results tab */}
                  {id === 'results' && submissionResult && (
                    <span className={`ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${submissionResult.verdict === 'ACCEPTED'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-rose-500/20 text-rose-400'
                      }`}>
                      {submissionResult.verdict === 'ACCEPTED' ? '✓' : '✗'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto px-5 pt-5 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-[#2B303B]">
            <AnimatePresence mode="wait">
              {leftTab === 'description' && (
                <motion.div key="desc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Suspense fallback={<LazyLoader />}>
                    <ProblemDescription problem={problem} linkTopics />
                  </Suspense>
                </motion.div>
              )}

              {leftTab === 'guide' && (
                <motion.div key="guide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Suspense fallback={<LazyLoader />}>
                    <ProblemGuide key={problem.id} problem={problem} solved={solved.has(problem.id)} />
                  </Suspense>
                </motion.div>
              )}

              {leftTab === 'discussion' && (
                <motion.div key="discussion" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Suspense fallback={<LazyLoader />}>
                    <ProblemDiscussions problem={problem} />
                  </Suspense>
                </motion.div>
              )}

              {leftTab === 'submissions' && (
                <motion.div key="subs" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Suspense fallback={<LazyLoader />}>
                    <ProblemSubmissions problemId={problem.id} onLoadCode={handleLoadCode} />
                  </Suspense>
                </motion.div>
              )}

              {leftTab === 'results' && submissionResult && (
                <motion.div key="results" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Suspense fallback={<LazyLoader />}>
                    {submissionResult.verdict === 'ACCEPTED' && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-5 text-sm">
                        {next && (
                          <Link to={`/problems/${next.slug}`} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-black font-medium">
                            Next problem: {next.title}<ArrowRight size={15} />
                          </Link>
                        )}
                        {problem.hasEditorial && (
                          <button onClick={() => setActiveLeftTab('guide')} className="text-[#FFB22C] hover:underline">Compare with our solution</button>
                        )}
                      </div>
                    )}
                    <VerdictResultPanel result={submissionResult} problem={problem} />
                  </Suspense>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* ── Drag handle ── */}
        <div
          onMouseDown={onDragStart}
          className="hidden lg:block w-1 cursor-col-resize bg-[#2B303B] hover:bg-[#FFB22C]/50 active:bg-[#FFB22C] transition-colors flex-shrink-0"
          title="Drag to resize"
        />

        {/* RIGHT PANEL */}
        <div ref={rightPanelRef} className="flex flex-col flex-shrink-0 h-[85vh] lg:h-auto lg:flex-1 overflow-hidden min-w-0">

          {/* Editor area (grows, shrinks based on bottom panel) */}
          <div className={`relative flex-1 overflow-hidden transition-all ${bottomOpen ? 'min-h-[200px]' : ''}`}>
            <CodeEditor
              onSubmit={() => judge('submitting')}
              onRun={() => judge('running')}
              isSubmitting={judging === 'submitting'}
              isRunning={judging === 'running'}
              problemSlug={slug}
              submitElsewhere={contestPath && !isAdmin ? { to: contestPath, label: 'Submit in the contest' } : undefined}
            />
            <JudgingOverlay visible={!!judging} mode={judging ?? 'running'} />
          </div>

          {askToSignIn && !signedIn && (
            <div className="flex-shrink-0 p-3 bg-[#15181E]">
              <SignInPrompt>Sign in to run and submit code. What you have written stays saved in this browser.</SignInPrompt>
            </div>
          )}

          {/* Bottom result panel — stays mounted so custom input survives closing it */}
          <motion.div
            initial={false}
            animate={{ height: bottomOpen ? 260 : 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="flex-shrink-0 overflow-hidden"
            style={{ visibility: bottomOpen ? 'visible' : 'hidden' }}
          >
            <ResultPanel
              key={problem.id}
              result={runResult}
              isRunning={judging === 'running'}
              isSubmitting={judging === 'submitting'}
              sampleInput={problem.sampleInput}
              onRun={(customInput) => judge('running', customInput)}
              active={bottomResultTab}
              onTabChange={setBottomResultTab}
              totalTestCases={problem.testCases?.length ?? 0}
            />
          </motion.div>

          {/* Toggle strip for bottom panel */}
          <button
            onClick={() => setBottomOpen(o => !o)}
            aria-label={bottomOpen ? 'Hide test panel' : 'Show test panel'}
            className="flex-shrink-0 h-6 flex items-center justify-center bg-[#15181E] border-t border-[#2B303B] hover:bg-[#1E2229] transition-colors group"
          >
            <motion.div
              animate={{ rotate: bottomOpen ? 0 : 180 }}
              transition={{ duration: 0.2 }}
              className="text-gray-600 group-hover:text-gray-400"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                <path d="M6 4L1 9h10L6 4z" />
              </svg>
            </motion.div>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProblemPage;
