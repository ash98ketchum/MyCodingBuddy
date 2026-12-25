// frontend/src/components/contest/contestUtils.ts
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/store';
import { ContestSubmission } from '@/services/contestApi';

export const useSignedIn = () => useAuthStore((s) => s.isAuthenticated && !s.isGuest && !!s.token);

export const problemLetter = (index: number) => String.fromCharCode(65 + index);

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });

export const formatDuration = (minutes: number) => {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return [days && `${days}d`, hours && `${hours}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(' ');
};

export const formatCountdown = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const clock = [Math.floor((total % 86400) / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  return days > 0 ? `${days}d ${clock}` : clock;
};

/** How far the server clock is ahead of this device, so a wrong local clock cannot shift the countdown. */
export const clockOffset = (serverTime: string) => new Date(serverTime).getTime() - Date.now();

export const useNow = (offset = 0) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now + offset;
};

/** Calls `callback` on an interval while the tab is visible, and right away when it becomes visible again. */
export const usePolling = (callback: () => void, intervalMs: number, enabled = true) => {
  const saved = useRef(callback);
  saved.current = callback;

  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!document.hidden) saved.current();
    };
    const id = setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs, enabled]);
};

export type ProblemProgress = 'solved' | 'attempted' | undefined;

export const getProgress = (submissions: ContestSubmission[], problemId: string): ProblemProgress => {
  const tries = submissions.filter((s) => s.problemId === problemId);
  if (tries.some((s) => s.verdict === 'ACCEPTED')) return 'solved';
  return tries.length > 0 ? 'attempted' : undefined;
};
