// frontend/src/types/index.ts
export interface User {
  id: string;
  username: string;
  email: string;
  fullName?: string;
  role: 'USER' | 'ADMIN';
  planType: 'FREE' | 'PREMIUM' | 'ENTERPRISE';
  rating: number;
  streak: number;
  avatar?: string;
  bio?: string;
  country?: string;
  organization?: string;
  /** Whether bio, country and organization appear on the public page. */
  showDetails?: boolean;
  /** False for accounts that only sign in with Google or GitHub. */
  hasPassword?: boolean;
  isPremium: boolean;
  needsEmailVerification?: boolean;
  createdAt: string;
  solvedStats?: {
    easy: number;
    medium: number;
    hard: number;
    total: number;
  };
}

export interface Problem {
  id: string;
  title: string;
  slug: string;
  description: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  rating: number;
  tags: string[];
  sampleInput: string;
  sampleOutput: string;
  explanation?: string;
  constraints?: string;
  timeLimit: number;
  memoryLimit: number;
  isFree: boolean;
  isPremium: boolean;
  acceptedCount: number;
  submissionCount: number;
  createdAt: string;
  testCases?: TestCase[];
  hints?: string[];
  hasEditorial?: boolean;
  /** Only administrators receive hidden problems. */
  isHidden?: boolean;
  /** Set while a running contest uses this problem. */
  liveContest?: { title: string; slug: string; order: number; endTime: string } | null;
}

export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  isHidden: boolean;
}

export interface TestCaseResult {
  testCaseNumber: number;
  passed: boolean;
  executionTime?: number;
  memoryUsed?: number;
  /** Hidden cases come without input and output. */
  hidden?: boolean;
  /** A run against the user's own input has no expected output. */
  custom?: boolean;
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  error?: string;
}

export interface Submission {
  id: string;
  userId: string;
  problemId: string;
  code: string;
  language: Language;
  verdict: Verdict;
  executionTime?: number;
  memoryUsed?: number;
  score: number;
  testCasesPassed: number;
  totalTestCases: number;
  errorMessage?: string;
  testResults?: TestCaseResult[] | null;
  isSampleRun?: boolean;
  /** The judge failed, so the verdict says nothing about the code. */
  judgeError?: boolean;
  createdAt: string;
  problem?: {
    id: string;
    title: string;
    slug: string;
    difficulty: string;
  };
  user?: {
    id: string;
    username: string;
  };
}

export type Language = 'JAVASCRIPT' | 'PYTHON' | 'JAVA' | 'CPP' | 'C';

export type Verdict =
  | 'QUEUED'
  | 'PENDING'
  | 'ACCEPTED'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'MEMORY_LIMIT_EXCEEDED'
  | 'RUNTIME_ERROR'
  | 'COMPILATION_ERROR';

export interface Contest {
  id: string;
  title: string;
  slug: string;
  description?: string;
  startTime: string;
  endTime: string;
  duration: number;
  isPublic: boolean;
  isPremium: boolean;
  ratingChange: boolean;
}

export interface LeaderboardEntry {
  /** Shared by people with the same rating; null without a rating. */
  rank: number | null;
  id: string;
  username: string;
  rating: number | null;
  avatar?: string;
  problemsSolved: number;
}

export interface DashboardStats {
  totalUsers: number;
  totalProblems: number;
  totalSubmissions: number;
  totalContests: number;
  premiumUsers: number;
  totalColleges: number;
  revenue: number;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    token: string;
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: any[];
}

export interface PublicProfile {
  id: string;
  username: string;
  rating: number | null;
  rank: number | null;
  createdAt: string;
  solvedStats: { easy: number; medium: number; hard: number; total: number };
  details: { bio: string | null; country: string | null; organization: string | null } | null;
  solvedProblems: { title: string; slug: string; difficulty: Problem['difficulty']; solvedAt: string }[];
  /** Submissions per UTC day, for example { '2026-01-31': 4 }. */
  activity: Record<string, number>;
  ratings: { rating: number; createdAt: string }[];
  contests: {
    title: string;
    slug: string;
    endTime: string;
    rank: number;
    score: number;
    ratingChange: number | null;
  }[];
}

interface NotificationBase {
  id: string;
  createdAt: string;
  unread: boolean;
}

export interface CommentNotification extends NotificationBase {
  preview: string;
  isReply: boolean;
  user: { username: string };
  discussion: { id: string; title: string };
}

export interface ContestReminder extends NotificationBase {
  contest: { title: string; slug: string; startTime: string };
}

export type Notification = CommentNotification | ContestReminder;

// Discussion Module Types
export interface Discussion {
  id: string;
  title: string;
  content: string;
  userId: string;
  user: {
    id: string;
    username: string;
    avatar?: string;
    rating?: number;
  };
  problemId?: string;
  problem?: {
    id: string;
    title: string;
    slug: string;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  };
  tags: string;
  upvotes: number;
  downvotes: number;
  viewCount: number;
  isPinned: boolean;
  isClosed: boolean;
  createdAt: string;
  updatedAt: string;
  comments?: Comment[];
  reactions?: Reaction[];
  votes?: Vote[];
  _count?: {
    comments: number;
    reactions: number;
  };
}

export interface Comment {
  id: string;
  content: string;
  userId: string;
  user: {
    id: string;
    username: string;
    avatar?: string;
    rating?: number;
  };
  discussionId: string;
  parentId?: string;
  replies?: Comment[];
  upvotes: number;
  downvotes: number;
  isAccepted: boolean;
  createdAt: string;
  updatedAt: string;
  reactions?: Reaction[];
  votes?: Vote[];
}

export interface Reaction {
  id: string;
  emoji: string;
  userId: string;
  user: {
    id: string;
    username: string;
  };
  discussionId?: string;
  commentId?: string;
  createdAt: string;
}

export interface Vote {
  id: string;
  type: 'UP' | 'DOWN';
  userId: string;
  discussionId?: string;
  commentId?: string;
  createdAt: string;
}
