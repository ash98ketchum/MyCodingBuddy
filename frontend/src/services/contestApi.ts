// frontend/src/services/contestApi.ts
import api from './api';
import adminApi from './adminAuthApi';
import { Language, Problem, Submission, Verdict } from '@/types';

export type ContestStatus = 'UPCOMING' | 'ACTIVE' | 'ENDED' | 'CANCELLED';

export interface ContestSummary {
  id: string;
  title: string;
  slug: string;
  description?: string | null;
  startTime: string;
  endTime: string;
  duration: number;
  contestType: 'WEEKLY_START' | 'WEEKLY_END' | 'CUSTOM';
  status: ContestStatus;
  finalized: boolean;
  isPublic: boolean;
  /** Whether results change ratings. Never true if the problems were public before the start. */
  ratingChange: boolean;
  isRegistered: boolean;
  _count: { participants: number; problems: number };
}

export interface ContestProblem {
  id: string;
  problemId: string;
  order: number;
  points: number;
  problem: Pick<Problem, 'id' | 'title' | 'slug' | 'difficulty' | 'tags' | 'isHidden'>;
}

export interface ContestParticipant {
  id: string;
  userId: string;
  score: number;
  penalty: number;
  rank: number | null;
  ratingChange: number;
  problemsSolved: number;
  isBanned: boolean;
  bannedReason: string | null;
  registeredAt: string;
}

export interface ContestDetail extends ContestSummary {
  problems: ContestProblem[];
  participantInfo: ContestParticipant | null;
  serverTime: string;
}

export interface ContestSubmission {
  id: string;
  problemId: string;
  verdict: Verdict;
  language: Language;
  createdAt: string;
}

export interface MyContestStatus {
  isRegistered: boolean;
  participant: ContestParticipant | null;
  submissions: ContestSubmission[];
}

export interface ContestAnnouncement {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface LeaderboardRow {
  rank: number | null;
  score: number;
  penalty: number;
  problemsSolved: number;
  ratingChange: number;
  user: { id: string; username: string; fullName?: string | null };
  problemStatus: Record<string, { solved: boolean; attempts: number; time?: number }>;
}

export interface ContestLeaderboard {
  contest: ContestSummary;
  problems: { id: string; order: number; points: number; title: string }[];
  rows: LeaderboardRow[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface ContestPage {
  data: ContestSummary[];
  pagination: Pagination;
}

export interface AdminParticipant extends ContestParticipant {
  user: { id: string; username: string; fullName?: string | null; email: string };
}

export interface ParticipantSolution extends ContestSubmission {
  code: string;
  testCasesPassed: number;
  totalTestCases: number;
  problem: Pick<Problem, 'id' | 'title' | 'slug' | 'difficulty'>;
}

export interface ContestPayload {
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  isPublic: boolean;
  ratingChange: boolean;
  status: 'UPCOMING' | 'CANCELLED';
  problemIds: { problemId: string; order: number; points: number }[];
}

/** `judgeError` marks an outage on our side, which never counts as an attempt. */
export type JudgedSubmission = Submission & { judgeError?: boolean };

const data = <T>(request: Promise<{ data?: T }>) => request.then((res) => res.data as T);

const FIRST_POLL_MS = 1500;
const SLOWEST_POLL_MS = 8000;
const MAX_POLL_MS = 180_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const contestApi = {
  list: (params: { status?: ContestStatus; page?: number; limit?: number }) =>
    api.get<ContestPage>('/contests', { params }),
  get: (slug: string) => data<ContestDetail>(api.get(`/contests/${slug}`)),
  leaderboard: (id: string) => data<ContestLeaderboard>(api.get(`/contests/${id}/leaderboard`)),
  announcements: (id: string) => data<ContestAnnouncement[]>(api.get(`/contests/${id}/announcements`)),
  problem: (slug: string) => data<Problem>(api.getProblem(slug)),

  // These need a signed-in user: a guest's 401 would redirect to /login
  myStatus: (id: string) => data<MyContestStatus>(api.get(`/contests/${id}/my-status`)),
  register: (id: string) => api.post(`/contests/${id}/register`),
  unregister: (id: string) => api.delete(`/contests/${id}/register`),
  submit: (input: {
    contestId: string;
    problemId: string;
    code: string;
    language: string;
    sampleOnly: boolean;
    customInput?: string;
  }) => data<{ submissionId: string }>(api.submitCode(input) as Promise<any>),

  /** Resolves with the final verdict, or null if judging takes too long or `isCancelled` turns true. */
  async waitForVerdict(submissionId: string, isCancelled: () => boolean): Promise<JudgedSubmission | null> {
    const startedAt = Date.now();
    let interval = FIRST_POLL_MS;
    while (!isCancelled() && Date.now() - startedAt < MAX_POLL_MS) {
      try {
        const submission = await data<JudgedSubmission>(api.getSubmissionStatus(submissionId) as Promise<any>);
        if (submission.verdict !== 'PENDING' && submission.verdict !== 'QUEUED') return submission;
      } catch {
        // a failed poll is retried like an unfinished one
      }
      await wait(interval);
      interval = Math.min(interval * 1.2, SLOWEST_POLL_MS);
    }
    return null;
  },
};

const admin = adminApi.api;
const adminData = <T>(request: Promise<unknown>) => data<T>(request as Promise<{ data?: T }>);

export const adminContestApi = {
  list: (params: { status?: ContestStatus; page?: number; limit?: number }) =>
    admin.get('/contests', { params }) as unknown as Promise<ContestPage>,
  get: (slug: string) => adminData<ContestDetail>(admin.get(`/contests/${slug}`)),
  create: (payload: Partial<ContestPayload>) => adminData<ContestSummary>(admin.post('/contests', payload)),
  update: (id: string, payload: Partial<ContestPayload>) => adminData<ContestSummary>(admin.put(`/contests/${id}`, payload)),
  remove: (id: string) => admin.delete(`/contests/${id}`),
  searchProblems: (search: string) =>
    adminData<{ problems: Problem[] }>(admin.get('/problems', { params: { search, limit: 20, visibility: 'all' } })),
  announcements: (id: string) => adminData<ContestAnnouncement[]>(admin.get(`/contests/${id}/announcements`)),
  announce: (id: string, title: string, message: string) =>
    admin.post(`/contests/${id}/announcements`, { title, message }),
  participants: (id: string) => adminData<AdminParticipant[]>(admin.get(`/contests/${id}/participants`)),
  ban: (id: string, userId: string, reason: string) =>
    admin.post(`/contests/${id}/participants/${userId}/ban`, reason ? { reason } : {}),
  unban: (id: string, userId: string) => admin.delete(`/contests/${id}/participants/${userId}/ban`),
  solutions: (id: string, userId: string) =>
    adminData<{ submissions: ParticipantSolution[] }>(admin.get(`/contests/${id}/participants/${userId}/solutions`)),
};

export type ProblemPayload = Pick<
  Problem,
  'title' | 'difficulty' | 'rating' | 'tags' | 'description' | 'constraints' | 'sampleInput' | 'sampleOutput'
> & {
  isHidden: boolean;
  testCases: { input: string; expectedOutput: string; isHidden: boolean }[];
};

export const adminProblemApi = {
  listHidden: async () => {
    const page = await adminData<{ problems: Problem[] }>(admin.get('/problems', { params: { visibility: 'hidden', limit: 100 } }));
    return page.problems;
  },
  get: (slug: string) => adminData<Problem>(admin.get(`/problems/${slug}`)),
  create: (payload: ProblemPayload) => admin.post('/problems', payload),
  update: (id: string, payload: Partial<ProblemPayload>) => admin.put(`/problems/${id}`, payload),
  remove: (id: string) => admin.delete(`/problems/${id}`),
};
