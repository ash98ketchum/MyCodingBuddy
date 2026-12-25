// frontend/src/services/api.ts
import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store';
import { Notification, Problem, PublicProfile } from '@/types';
import { API_URL } from './config';
import { isOutage, watchServer } from './serverStatus';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** The caller shows its own errors, so no toast is needed. */
    silent?: boolean;
    /** The page shows a message that belongs to one form field next to that field. */
    fieldErrors?: boolean;
  }
}

/** In-flight GET request deduplication cache */
const inFlightRequests = new Map<string, Promise<any>>();

/** Exponential backoff retry for 429 responses */
const retryWithBackoff = async (fn: () => Promise<any>, retries = 3, delay = 500): Promise<any> => {
  try {
    return await fn();
  } catch (err: any) {
    if (retries > 0 && err?.response?.status === 429) {
      await new Promise((res) => setTimeout(res, delay));
      return retryWithBackoff(fn, retries - 1, delay * 2);
    }
    throw err;
  }
};

class ApiService {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    watchServer(this.api);

    // Request interceptor
    this.api.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.api.interceptors.response.use(
      (response) => response.data,
      (error: AxiosError<any>) => {
        const status = error.response?.status;
        const message = error.response?.data?.message || 'Something went wrong';
        const isLogin = error.config?.url === '/auth/login';
        const token = localStorage.getItem('token');

        if (error.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
          // Sessions from before this rule don't know it yet. This shows the reminder
          const { user, setAuth } = useAuthStore.getState();
          if (user && token) setAuth({ ...user, needsEmailVerification: true }, token);
        }

        if (status === 401 && !isLogin) {
          // Guests have no token, so there is no session to end
          if (token && error.config?.headers?.Authorization === `Bearer ${token}`) {
            useAuthStore.getState().logout();
            toast.error('Session expired. Please login again.');
          }
        } else if (error.config?.fieldErrors && error.response?.data?.field) {
          // The page shows it next to the field
        } else if (error.config?.silent || (isLogin && (!status || status === 401))) {
          // The page shows these itself
        } else if (isOutage(error)) {
          // The status banner covers pages that fail to load, but an action needs its own answer
          if (error.config?.method?.toUpperCase() !== 'GET') {
            toast.error('We could not reach the server. Please try again in a moment.');
          }
        } else if (status === 429) {
          // Silently handle 429 — retryWithBackoff will catch this upstream;
          // only show toast if it's a mutation (non-GET)
          const method = error.config?.method?.toUpperCase();
          if (method && method !== 'GET') {
            toast.error('Too many requests. Please wait a moment and try again.');
          }
        } else if (status === 503) {
          toast.error(message);
        } else if (status && status >= 500) {
          toast.error('Server error. Please try again later.');
        } else if (status !== 404) {
          // Suppress 404s from polluting toasts — callers handle those
          toast.error(message);
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * Deduplicated GET — if the same URL is already in flight, reuse the
   * existing Promise instead of firing a second request.
   */
  async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const cacheKey = url + JSON.stringify(config?.params ?? {});
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey) as Promise<T>;
    }
    const promise = retryWithBackoff(() => this.api.get<T, T>(url, config)).finally(() => {
      inFlightRequests.delete(cacheKey);
    });
    inFlightRequests.set(cacheKey, promise);
    return promise;
  }

  async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return this.api.post(url, data, config) as Promise<T>;
  }

  async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    return this.api.put(url, data, config) as Promise<T>;
  }

  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return this.api.delete(url, config) as Promise<T>;
  }

  // Auth
  async register(data: any) {
    return this.api.post('/auth/register', data, { fieldErrors: true });
  }

  async login(data: any) {
    return this.api.post('/auth/login', data);
  }

  /** The other sign-in options that are set up on the server. */
  async getSignInProviders(): Promise<{ google: boolean; github: boolean }> {
    return (await this.get('/auth/providers', { silent: true })).data;
  }

  async getProfile() {
    return this.get('/auth/profile');
  }

  async updateProfile(data: any) {
    return this.api.put('/auth/profile', data, { fieldErrors: true });
  }

  async changePassword(data: { currentPassword: string; newPassword: string }) {
    return this.api.post('/auth/change-password', data, { fieldErrors: true });
  }

  /** Accounts without a password confirm with their username instead. */
  async deleteAccount(data: { password?: string; username?: string }) {
    return this.api.post('/auth/delete-account', data, { fieldErrors: true });
  }

  async verifyEmail(token: string) {
    return this.api.post('/auth/verify-email', { token }, { silent: true });
  }

  async resendVerificationEmail(): Promise<{ alreadyVerified: boolean }> {
    return (await this.post('/auth/verify-email/resend', undefined, { silent: true })).data;
  }

  /** IDs of the problems the user has solved, of those only tried, and of those saved for later. */
  async getProgress(): Promise<{ solved: string[]; attempted: string[]; bookmarked: string[] }> {
    return (await this.get('/submissions/progress')).data;
  }

  // Problems
  async getProblems(params?: any) {
    return this.get('/problems', { params });
  }

  /** The API returns at most 100 problems per page. */
  async getAllProblems(): Promise<Problem[]> {
    const getPage = async (page: number) => (await this.getProblems({ page, limit: 100 })).data;
    const first = await getPage(1);
    const rest = await Promise.all(
      Array.from({ length: first.pagination.pages - 1 }, (_, i) => getPage(i + 2))
    );
    return [first, ...rest].flatMap((data) => data.problems);
  }

  async getProblem(slug: string) {
    return this.get(`/problems/${slug}`);
  }

  async getEditorial(slug: string): Promise<string> {
    return (await this.get(`/problems/${slug}/editorial`)).data.editorial;
  }

  async setBookmark(id: string, saved: boolean) {
    return saved ? this.api.put(`/problems/${id}/bookmark`) : this.api.delete(`/problems/${id}/bookmark`);
  }

  async createProblem(data: any) {
    return this.api.post('/problems', data);
  }

  async updateProblem(id: string, data: any) {
    return this.api.put(`/problems/${id}`, data);
  }

  async deleteProblem(id: string) {
    return this.api.delete(`/problems/${id}`);
  }

  async getProblemStats() {
    return this.get('/problems/stats');
  }

  async getGlobalStats() {
    return this.get('/problems/global-stats');
  }

  async getPublicProfile(username: string): Promise<PublicProfile> {
    return (await this.get(`/users/${encodeURIComponent(username)}`)).data;
  }

  async getUnreadNotifications(): Promise<number> {
    return (await this.get('/notifications/unread', { silent: true })).data.unread;
  }

  /** The latest notifications. Loading them marks them as read. */
  async readNotifications(): Promise<Notification[]> {
    return (await this.post('/notifications/read', undefined, { silent: true })).data;
  }

  // Discussion Module APIs
  async getDiscussions(params?: {
    page?: number;
    limit?: number;
    problemId?: string;
    tags?: string;
    sort?: 'recent' | 'popular' | 'unanswered';
  }) {
    return this.get('/discussions', { params });
  }

  async getDiscussionById(id: string) {
    return this.get(`/discussions/${id}`);
  }

  async createDiscussion(data: {
    title: string;
    content: string;
    problemId?: string;
    tags?: string;
  }) {
    return this.api.post('/discussions', data);
  }

  async updateDiscussion(id: string, data: { title: string; content: string; tags?: string }) {
    return this.api.put(`/discussions/${id}`, data);
  }

  async deleteDiscussion(id: string) {
    return this.api.delete(`/discussions/${id}`);
  }

  async createComment(data: {
    discussionId: string;
    content: string;
    parentId?: string;
  }) {
    return this.api.post(`/discussions/${data.discussionId}/comments`, data);
  }

  async updateComment(id: string, content: string) {
    return this.api.put(`/comments/${id}`, { content });
  }

  async deleteComment(id: string) {
    return this.api.delete(`/comments/${id}`);
  }

  async markAsAccepted(id: string) {
    return this.api.post(`/comments/${id}/accept`);
  }

  async toggleReaction(data: { emoji: string; discussionId?: string; commentId?: string }) {
    return this.api.post('/reactions', data);
  }

  async getReactions(params: { discussionId?: string; commentId?: string }) {
    return this.get('/reactions', { params });
  }

  async vote(data: { type: 'UP' | 'DOWN'; discussionId?: string; commentId?: string }) {
    return this.api.post('/vote', data);
  }

  async removeVote(data: { discussionId?: string; commentId?: string }) {
    return this.api.delete('/vote', { data });
  }

  // Submissions
  async submitCode(data: any) {
    return this.api.post('/submissions', data);
  }

  async getSubmission(id: string) {
    return this.get(`/submissions/${id}`);
  }

  async getUserSubmissions(params?: any) {
    return this.get('/submissions/my', { params });
  }

  async getSubmissionStatus(id: string) {
    // Submission status polling — NOT deduplicated intentionally (each poll is unique)
    return this.api.get(`/submissions/${id}/status`, { silent: true });
  }

  async getLeaderboard(params?: any) {
    return this.get('/submissions/leaderboard', { params });
  }

  // Support
  async sendSupportRequest(kind: 'contact' | 'bug-report' | 'feature-request', data: any) {
    return this.api.post(`/support/${kind}`, data, { silent: true });
  }

  async optOutOfProgram(token: string): Promise<any> {
    return this.api.post('/admin/college/invitation/opt-out', { token }, { silent: true });
  }
}

export const api = new ApiService();
export default api;
