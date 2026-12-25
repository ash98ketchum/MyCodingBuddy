import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { create } from 'zustand';
import { API_URL } from './config';

/** A request that takes longer than this usually means the server is waking up. */
const SLOW_MS = 5_000;
const FIRST_CHECK_MS = 3_000;
const MAX_CHECK_MS = 30_000;
/** An outage this soon after the last one keeps the longer wait between checks. */
const STABLE_MS = 60_000;

interface ServerStatus {
  status: 'ok' | 'slow' | 'down' | 'offline';
  /** Goes up each time the server comes back, so failed pages know when to load again. */
  recoveries: number;
}

export const useServerStatus = create<ServerStatus>(() => ({
  status: navigator.onLine ? 'ok' : 'offline',
  recoveries: 0,
}));

const isDown = () => ['down', 'offline'].includes(useServerStatus.getState().status);

/** True when the server could not be reached at all, unlike an error that our own API reports. */
export const isOutage = (error: AxiosError) => {
  if (axios.isCancel(error)) return false;
  if (!error.response) return error.code !== 'ERR_BAD_REQUEST';
  const { status, data } = error.response;
  // The host answers for a stopped server with an HTML page. Our API always sends JSON
  return [502, 503, 504].includes(status) && typeof data !== 'object';
};

let checkTimer: ReturnType<typeof setTimeout> | undefined;
let wait = FIRST_CHECK_MS;
let recoveredAt = 0;

const markUp = () => {
  if (!isDown()) return;
  clearTimeout(checkTimer);
  recoveredAt = Date.now();
  useServerStatus.setState((s) => ({ status: 'ok', recoveries: s.recoveries + 1 }));
};

const check = async () => {
  try {
    const response = await fetch(`${API_URL}/problems?limit=1`, { cache: 'no-store' });
    if (response.status < 500) return markUp();
  } catch {
    // still down
  }
  if (isDown()) scheduleCheck();
};

const scheduleCheck = () => {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(check, wait);
  wait = Math.min(wait * 2, MAX_CHECK_MS);
};

const markDown = () => {
  if (isDown()) return;
  if (Date.now() - recoveredAt > STABLE_MS) wait = FIRST_CHECK_MS;
  useServerStatus.setState({ status: navigator.onLine ? 'down' : 'offline' });
  scheduleCheck();
};

window.addEventListener('offline', () => {
  clearTimeout(checkTimer);
  useServerStatus.setState({ status: 'offline' });
});
window.addEventListener('online', () => {
  if (useServerStatus.getState().status !== 'offline') return;
  useServerStatus.setState({ status: 'down' });
  wait = FIRST_CHECK_MS;
  check();
});

/** Keeps the status up to date from the requests that `instance` makes. */
export const watchServer = (instance: AxiosInstance) => {
  const timers = new Map<InternalAxiosRequestConfig, ReturnType<typeof setTimeout>>();
  const slow = new Set<InternalAxiosRequestConfig>();

  const settle = (config?: InternalAxiosRequestConfig) => {
    if (!config) return;
    clearTimeout(timers.get(config));
    timers.delete(config);
    slow.delete(config);
    if (slow.size === 0 && useServerStatus.getState().status === 'slow') useServerStatus.setState({ status: 'ok' });
  };

  instance.interceptors.request.use((config) => {
    timers.set(config, setTimeout(() => {
      slow.add(config);
      if (!isDown()) useServerStatus.setState({ status: 'slow' });
    }, SLOW_MS));
    return config;
  });

  instance.interceptors.response.use(
    (response) => {
      settle(response.config);
      markUp();
      return response;
    },
    (error: AxiosError) => {
      settle(error.config);
      if (isOutage(error)) markDown();
      else if (error.response) markUp();
      return Promise.reject(error);
    }
  );
};
