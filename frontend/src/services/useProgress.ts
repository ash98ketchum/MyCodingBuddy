import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '@/store';
import { Problem } from '@/types';
import api from './api';

const NONE = { solved: new Set<string>(), attempted: new Set<string>(), bookmarked: new Set<string>() };

/** Which problems the signed-in user has solved, tried and saved for later. */
export const useProgress = () => {
  const token = useAuthStore((s) => s.token);
  const [progress, setProgress] = useState(NONE);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const { solved, attempted, bookmarked } = await api.getProgress();
      if (useAuthStore.getState().token !== token) return;
      setProgress({ solved: new Set(solved), attempted: new Set(attempted), bookmarked: new Set(bookmarked) });
      setLoaded(true);
    } catch {
      // the pages are still useful without the marks
    }
  }, [token]);

  useEffect(() => {
    setProgress(NONE);
    setLoaded(false);
    reload();
  }, [reload]);

  const toggleBookmark = async (problemId: string) => {
    const save = !progress.bookmarked.has(problemId);
    const mark = (on: boolean) => setProgress((current) => {
      const bookmarked = new Set(current.bookmarked);
      if (on) bookmarked.add(problemId);
      else bookmarked.delete(problemId);
      return { ...current, bookmarked };
    });
    mark(save);
    try {
      await api.setBookmark(problemId, save);
    } catch {
      mark(!save); // the API client already shows the reason
    }
  };

  return { ...progress, loaded, reload, toggleBookmark };
};

const DIFFICULTY_ORDER = { EASY: 1, MEDIUM: 2, HARD: 3 };
export const byTitle = (a: Problem, b: Problem) => a.title.localeCompare(b.title);
export const byDifficulty = (a: Problem, b: Problem) =>
  DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] || byTitle(a, b);

/** The next unsolved problem after this one, easiest first and A to Z, starting over at the end. */
export const nextUnsolved = (problems: Problem[], solved: Set<string>, currentId: string) => {
  const sorted = [...problems].sort(byDifficulty);
  const position = sorted.findIndex((p) => p.id === currentId);
  return [...sorted.slice(position + 1), ...sorted.slice(0, position)].find((p) => !solved.has(p.id));
};

export const pickRandom = <T,>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

/** Where the problem list was left, so "back" returns to the same search and order. */
const LIST_KEY = 'problem_list';
export const rememberList = (search: string) => sessionStorage.setItem(LIST_KEY, search);
export const problemListPath = () => `/problems${sessionStorage.getItem(LIST_KEY) ?? ''}`;
