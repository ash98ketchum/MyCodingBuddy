// backend/src/services/judge.service.ts
import Queue from 'bull';
import { config } from '@/config';

interface SubmissionJob {
  submissionId: string;
  code: string;
  language: string;
  sampleOnly?: boolean;
  customInput?: string;
}

const ADD_TIMEOUT_MS = 10_000;

const jobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: true,
  removeOnFail: 1000,
};

// Mock Queue for local development without Redis
class MockQueue {
  private handler: ((job: any) => Promise<any>) | null = null;
  private listeners: Record<string, Function[]> = {};
  private waiting: any[] = [];

  constructor(public name: string) {
    console.log(`⚠️  Using In-Memory MockQueue for ${name}`);
  }

  async add(data: SubmissionJob) {
    const job = { id: Math.random().toString(36).substring(7), data, attemptsMade: 0 };
    if (this.handler) this.run(job, 500);
    else this.waiting.push(job);
    return job;
  }

  process(_concurrency: number, handler: (job: any) => Promise<any>) {
    this.handler = handler;
    this.waiting.splice(0).forEach((job) => this.run(job, 500));
  }

  private run(job: any, delay: number) {
    setTimeout(async () => {
      try {
        await this.handler!(job);
        this.emit('completed', job, {});
      } catch (err: any) {
        job.attemptsMade++;
        if (job.attemptsMade < jobOptions.attempts) {
          this.run(job, jobOptions.backoff.delay);
        } else {
          job.finishedOn = Date.now();
        }
        this.emit('failed', job, err);
      }
    }, delay);
  }

  on(event: string, callback: Function) {
    (this.listeners[event] ??= []).push(callback);
    return this;
  }

  private emit(event: string, ...args: any[]) {
    this.listeners[event]?.forEach((callback) => callback(...args));
  }

  async close() {}
}

const bullRedisOpts = config.redis.url.startsWith('rediss://')
  ? { url: config.redis.url, tls: { rejectUnauthorized: false } }
  : config.redis.url; // ioredis parses host/port/db from the URL string

// MockQueue is ONLY used when Redis is explicitly disabled.
// Real Redis-backed queue is used in all other cases (including local dev with REDIS_URL=redis://localhost:6379).
export const submissionQueue = config.redis.disabled
  ? (new MockQueue('code-submissions') as any)
  : new Queue<SubmissionJob>('code-submissions', {
    redis: bullRedisOpts as any,
    defaultJobOptions: jobOptions,
  });

export const addSubmissionToQueue = async (jobData: SubmissionJob) => {
  let timer: NodeJS.Timeout;
  try {
    // Bull waits forever for Redis to come back; the request must not
    const job: any = await Promise.race([
      submissionQueue.add(jobData, { priority: 1 }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Queue timed out')), ADD_TIMEOUT_MS);
      }),
    ]);
    return job.id;
  } catch (error) {
    console.error('Failed to add submission to queue:', error);
    throw error;
  } finally {
    clearTimeout(timer!);
  }
};

// Monitor queue events
submissionQueue.on('completed', (job) => {
  console.log(`✅ Job ${job.id} completed successfully`);
});

submissionQueue.on('failed', (job, err) => {
  console.error(`❌ Job ${job?.id} failed:`, err.message);
});

submissionQueue.on('stalled', (job) => {
  console.warn(`⚠️  Job ${job.id} stalled`);
});
