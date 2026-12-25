// frontend/src/pages/ProblemsPage.tsx
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore, useProblemStore } from '@/store';
import { Problem } from '@/types';
import api from '@/services/api';
import { byDifficulty, byTitle, pickRandom, rememberList, useProgress } from '@/services/useProgress';
import { acceptance } from '@/services/verdicts';
import { Bookmark, CheckCircle, CircleDot, Search, Filter, List, Rows3, Shuffle, TrendingUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import { Badge, Button, Skeleton, Input } from '../components/ui';

const PAGE_SIZE = 20;

const ProblemsPage = () => {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  const signedIn = useAuthStore((s) => Boolean(s.token));
  const { solved, attempted, bookmarked, toggleBookmark } = useProgress();
  const { compactList, setCompactList } = useProblemStore();

  // Kept in the address, so the list looks the same after going back from a problem
  const [params, setParams] = useSearchParams();
  const searchQuery = params.get('q') ?? '';
  const selectedDifficulty = params.get('difficulty') ?? 'all';
  const sortBy = params.get('sort') ?? 'title';
  const selectedTopic = params.get('topic') ?? '';
  const selectedStatus = signedIn ? params.get('status') ?? 'all' : 'all';
  useEffect(() => rememberList(params.size ? `?${params}` : ''), [params]);
  const visibleCount = Math.max(Number(params.get('show')) || 0, PAGE_SIZE);
  const setParam = (name: string, value: string, defaultValue: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (name !== 'show') next.delete('show');
      if (value === defaultValue) next.delete(name);
      else next.set(name, value);
      return next;
    }, { replace: true });

  useEffect(() => {
    let cancelled = false;

    const loadProblems = async () => {
      try {
        const allProblems = await api.getAllProblems();
        if (!cancelled) setProblems(allProblems);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadProblems();
    return () => { cancelled = true; };
  }, []);

  // Filter and sort problems
  const hasStatus: Record<string, (id: string) => boolean> = {
    all: () => true,
    solved: (id) => solved.has(id),
    attempted: (id) => attempted.has(id),
    todo: (id) => !solved.has(id) && !attempted.has(id),
    saved: (id) => bookmarked.has(id),
  };
  // Everything but the difficulty, so its buttons can show how many problems each of them would list
  const matchingProblems = problems
    .filter((problem) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        problem.title.toLowerCase().includes(query) || problem.tags?.some((tag) => tag.toLowerCase().includes(query));
      const matchesTopic = !selectedTopic || problem.tags?.includes(selectedTopic);
      return matchesSearch && matchesTopic && (hasStatus[selectedStatus] ?? hasStatus.all)(problem.id);
    })
    .sort((a, b) => {
      if (sortBy === 'difficulty') return byDifficulty(a, b);
      if (sortBy === 'acceptance') {
        const acceptanceA = (a.acceptedCount / a.submissionCount) * 100 || 0;
        const acceptanceB = (b.acceptedCount / b.submissionCount) * 100 || 0;
        return acceptanceB - acceptanceA || byTitle(a, b);
      }
      return byTitle(a, b);
    });
  const filteredProblems = matchingProblems.filter(
    (problem) => selectedDifficulty === 'all' || problem.difficulty.toLowerCase() === selectedDifficulty
  );
  const countOf = (difficulty: string) => matchingProblems.filter((p) => p.difficulty === difficulty).length;

  const openRandom = () => {
    const pick = pickRandom(filteredProblems.filter((problem) => !solved.has(problem.id)));
    if (pick) navigate(`/problems/${pick.slug}`);
    else toast('You have solved every problem in this list');
  };

  const topicCounts = new Map<string, number>();
  problems.forEach((problem) => problem.tags?.forEach((tag) => topicCounts.set(tag, (topicCounts.get(tag) ?? 0) + 1)));
  const topics = [...topicCounts].sort(([a], [b]) => a.localeCompare(b));
  const visibleProblems = filteredProblems.slice(0, visibleCount);

  const difficulties = [
    { value: 'all', label: 'All', count: matchingProblems.length },
    { value: 'easy', label: 'Easy', count: countOf('EASY') },
    { value: 'medium', label: 'Medium', count: countOf('MEDIUM') },
    { value: 'hard', label: 'Hard', count: countOf('HARD') },
  ];

  if (loading) {
    return (
      <div className="container-custom py-8">
        <div className="mb-8">
          <Skeleton variant="text" className="h-10 w-48 mb-4" />
          <Skeleton variant="text" className="h-6 w-96" />
        </div>

        <div className="flex gap-4 mb-6">
          <Skeleton variant="rectangular" className="h-12 flex-1 max-w-md" />
          <Skeleton variant="rectangular" className="h-12 w-32" />
        </div>

        <div className="space-y-3">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} variant="rectangular" className="h-20 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="container-custom py-24 text-center">
        <h1 className="text-xl font-semibold mb-4">Could not load the problems</h1>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background py-8">
      <div className="container-custom">
        {/* Header */}
        <motion.div
          className="mb-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="text-4xl font-bold mb-2">
            Problem Set
          </h1>
          <p className="text-text-secondary text-lg">
            {problems.length} coding problems
          </p>
        </motion.div>

        {/* Search and Filters */}
        <motion.div
          className="mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="flex flex-col md:flex-row gap-4 mb-4">
            {/* Search */}
            <div className="flex-1">
              <Input
                type="text"
                placeholder="Search by title or topic..."
                aria-label="Search problems"
                leftIcon={<Search size={18} />}
                value={searchQuery}
                onChange={(e) => setParam('q', e.target.value, '')}
              />
            </div>

            {/* Topic */}
            <select
              value={selectedTopic}
              aria-label="Filter by topic"
              onChange={(e) => setParam('topic', e.target.value, '')}
              className="px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors bg-white"
            >
              <option value="">All topics</option>
              {selectedTopic && !topicCounts.has(selectedTopic) && <option value={selectedTopic}>{selectedTopic}</option>}
              {topics.map(([topic, count]) => (
                <option key={topic} value={topic}>{topic} ({count})</option>
              ))}
            </select>

            {/* Status */}
            {signedIn && (
              <select
                value={selectedStatus}
                aria-label="Filter by status"
                onChange={(e) => setParam('status', e.target.value, 'all')}
                className="px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors bg-white"
              >
                <option value="all">Any status</option>
                <option value="solved">Solved ({solved.size})</option>
                <option value="attempted">Attempted ({attempted.size})</option>
                <option value="todo">Not started ({problems.length - solved.size - attempted.size})</option>
                <option value="saved">Saved for later ({bookmarked.size})</option>
              </select>
            )}

            {/* Sort */}
            <select
              value={sortBy}
              aria-label="Sort problems"
              onChange={(e) => setParam('sort', e.target.value, 'title')}
              className="px-4 py-3 rounded-lg border-2 border-gray-200 focus:border-accent focus:outline-none transition-colors bg-white"
            >
              <option value="title">Sort by Title</option>
              <option value="difficulty">Sort by Difficulty</option>
              <option value="acceptance">Sort by Acceptance</option>
            </select>
          </div>

          {/* Difficulty Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {difficulties.map((diff) => (
              <button
                key={diff.value}
                onClick={() => setParam('difficulty', diff.value, 'all')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${selectedDifficulty === diff.value
                  ? 'bg-accent text-white shadow-md'
                  : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'
                  }`}
              >
                {diff.label} ({diff.count})
              </button>
            ))}
            <div className="flex items-center gap-2 sm:ml-auto">
              <Button size="sm" variant="secondary" onClick={openRandom} icon={<Shuffle size={16} />}>
                {signedIn ? 'Random unsolved' : 'Random problem'}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCompactList(!compactList)}
                icon={compactList ? <Rows3 size={16} /> : <List size={16} />}
              >
                {compactList ? 'Detailed view' : 'Compact view'}
              </Button>
            </div>
          </div>
        </motion.div>

        {/* Problems List */}
        <div className={compactList ? 'space-y-1' : 'space-y-3'}>
          {filteredProblems.length === 0 ? (
            <div className="card p-12 text-center">
              <Filter className="mx-auto mb-4 text-gray-400" size={48} />
              <h3 className="text-xl font-semibold mb-2">No Problems Found</h3>
              <p className="text-text-secondary">
                Try adjusting your search or filters
              </p>
            </div>
          ) : (
            visibleProblems.map((problem, index) => (
              <motion.div
                key={problem.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index, 10) * 0.05 }}
              >
                <div>
                  <div className={`card-hover group relative ${compactList ? 'px-4 py-2' : 'p-5'}`}>
                    <div className="flex items-center justify-between gap-4">
                      {/* Problem Info */}
                      <div className="flex-1 min-w-0">
                        <div className={`flex items-center gap-3 ${compactList ? '' : 'mb-2'}`}>
                          <h3 className={`${compactList ? '' : 'text-lg '}font-semibold text-gray-900 dark:text-gray-100 group-hover:text-accent transition-colors truncate`}>
                            {/* The link covers the whole card; the topic buttons sit above it */}
                            <Link to={`/problems/${problem.slug}`} className="after:absolute after:inset-0">{problem.title}</Link>
                          </h3>
                          {solved.has(problem.id) && (
                            <span className="flex-shrink-0 flex items-center gap-1 text-sm font-medium text-success"><CheckCircle size={18} />Solved</span>
                          )}
                          {attempted.has(problem.id) && (
                            <span className="flex-shrink-0 flex items-center gap-1 text-sm font-medium text-amber-700"><CircleDot size={18} />Attempted</span>
                          )}
                          {compactList && <Badge variant={problem.difficulty.toLowerCase() as any}>{problem.difficulty}</Badge>}
                        </div>
                        {!compactList && <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
                          <Badge variant={problem.difficulty.toLowerCase() as any}>
                            {problem.difficulty}
                          </Badge>
                          {problem.tags && Array.isArray(problem.tags) && problem.tags.map((tag: string) => (
                            <button
                              key={tag}
                              onClick={() => setParam('topic', tag, '')}
                              title={`Show ${tag} problems`}
                              className="relative badge badge-tag hover:text-accent"
                            >
                              {tag}
                            </button>
                          ))}
                        </div>}
                      </div>

                      {/* Stats */}
                      <div className="hidden md:flex items-center gap-6 text-sm">
                        <div className="text-center">
                          <div className="flex items-center gap-1 text-text-secondary">
                            <TrendingUp size={16} />
                            <span className="font-medium">
                              {acceptance(problem)}
                            </span>
                          </div>
                          {!compactList && <div className="text-xs text-text-tertiary">Acceptance</div>}
                        </div>

                        <div className={compactList ? 'hidden' : 'text-center'}>
                          <div className="font-medium text-text-secondary">
                            {problem.submissionCount || 0}
                          </div>
                          <div className="text-xs text-text-tertiary">Submissions</div>
                        </div>
                      </div>
                      {signedIn && (
                        <button
                          onClick={() => toggleBookmark(problem.id)}
                          aria-pressed={bookmarked.has(problem.id)}
                          aria-label={`Save ${problem.title} for later`}
                          title={bookmarked.has(problem.id) ? 'Remove from saved problems' : 'Save for later'}
                          className={`relative flex-shrink-0 p-2 rounded-lg hover:bg-gray-100 ${bookmarked.has(problem.id) ? 'text-accent-600' : 'text-gray-500'}`}
                        >
                          <Bookmark size={18} fill={bookmarked.has(problem.id) ? 'currentColor' : 'none'} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>

        {/* Results count */}
        <div className="mt-6 text-center text-sm text-text-secondary">
          Showing {visibleProblems.length} of {filteredProblems.length} {filteredProblems.length === 1 ? 'problem' : 'problems'}
        </div>
        {visibleProblems.length < filteredProblems.length && (
          <div className="mt-4 text-center">
            <Button variant="secondary" onClick={() => setParam('show', String(visibleCount + PAGE_SIZE), '')}>
              Show more
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProblemsPage;
