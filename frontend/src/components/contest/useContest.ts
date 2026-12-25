// frontend/src/components/contest/useContest.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { ContestDetail, contestApi, MyContestStatus } from '@/services/contestApi';
import { clockOffset, usePolling, useSignedIn } from './contestUtils';

const REFRESH_MS = 60_000;

/** Loads a contest by slug plus, for signed-in users, their own registration and submissions. */
export const useContest = (slug: string) => {
  const signedIn = useSignedIn();
  const [contest, setContest] = useState<ContestDetail | null>(null);
  const [mine, setMine] = useState<MyContestStatus | null>(null);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<'missing' | 'failed' | null>(null);
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const detail = await contestApi.get(slug);
      const status = signedIn ? await contestApi.myStatus(detail.id) : null;
      if (request !== latestRequest.current) return;
      setOffset(clockOffset(detail.serverTime));
      setContest(detail);
      setMine(status);
      setError(null);
    } catch (err: any) {
      if (request === latestRequest.current) setError(err?.response?.status === 404 ? 'missing' : 'failed');
    }
  }, [slug, signedIn]);

  useEffect(() => {
    setContest(null);
    setMine(null);
    setError(null);
    reload();
    return () => {
      latestRequest.current++; // eslint-disable-line react-hooks/exhaustive-deps -- a counter, not a DOM node
    };
  }, [reload]);

  const settled = contest?.finalized || contest?.status === 'CANCELLED';
  usePolling(reload, REFRESH_MS, !!contest && !settled);

  return { contest, mine, offset, error, signedIn, reload };
};
