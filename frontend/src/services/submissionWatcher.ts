import { io } from 'socket.io-client';
import api from './api';
import { SOCKET_URL } from './config';
import { Submission } from '@/types';

const FIRST_INTERVAL_MS = 1_500;
const MAX_INTERVAL_MS = 8_000;
const MAX_WAIT_MS = 180_000;

const isJudged = (submission: Submission) => submission.verdict !== 'PENDING' && submission.verdict !== 'QUEUED';

/**
 * Resolves with the final verdict, or null when judging takes too long or `signal` is aborted.
 * Polling is enough on its own; the socket only makes the result arrive sooner.
 */
export async function waitForVerdict(submissionId: string, signal: AbortSignal): Promise<Submission | null> {
  let wake = () => {};

  const socket = io(SOCKET_URL, {
    auth: { token: localStorage.getItem('token') },
    transports: ['websocket', 'polling'],
  });
  socket.on('connect', () => socket.emit('join_submission', submissionId));
  socket.on('submission:completed', (event: { submissionId?: string }) => {
    if (event?.submissionId === submissionId) wake();
  });
  socket.on('submission:error', () => socket.disconnect());

  const onAbort = () => wake();
  signal.addEventListener('abort', onAbort);

  const startedAt = Date.now();
  let interval = FIRST_INTERVAL_MS;
  try {
    while (!signal.aborted && Date.now() - startedAt < MAX_WAIT_MS) {
      const woken = new Promise<void>((resolve) => { wake = resolve; });
      try {
        const res: any = await api.getSubmissionStatus(submissionId);
        if (signal.aborted) return null;
        if (isJudged(res.data)) return res.data;
      } catch (error: any) {
        if ([401, 403, 404].includes(error?.response?.status)) throw error;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([woken, new Promise<void>((resolve) => { timer = setTimeout(resolve, interval); })]);
      clearTimeout(timer);
      interval = Math.min(interval * 1.25, MAX_INTERVAL_MS);
    }
    return null;
  } finally {
    signal.removeEventListener('abort', onAbort);
    socket.disconnect();
  }
}
