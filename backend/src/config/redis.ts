// backend/src/config/redis.ts
import Redis from 'ioredis';
import { config } from './index';

const redisUrl = config.redis.url;
const isTls = redisUrl.startsWith('rediss://');

const redisOptions = {
  maxRetriesPerRequest: 1,
  enableReadyCheck: false,
  connectTimeout: 10000, // 10s timeout
  retryStrategy(times: number) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
  ...(isTls ? {
    tls: {
      rejectUnauthorized: false,
    },
  } : {}),
};

// Stand-in for REDIS_DISABLED=true: every read is a cache miss and writes are dropped.
const createDisabledRedis = () =>
  ({
    get: async () => null,
    set: async () => 'OK',
    setex: async () => 'OK',
    del: async () => 0,
    ping: async () => 'PONG',
    quit: async () => 'OK',
    disconnect: () => undefined,
  }) as unknown as Redis;

const connect = () => {
  const client = new Redis(redisUrl, redisOptions);

  client.on('connect', () => {
    console.log('✅ Redis connected successfully');
  });

  client.on('error', (err) => {
    console.error('❌ Redis connection error:', err.message);
  });

  return client;
};

const redis = config.redis.disabled ? createDisabledRedis() : connect();

/** Dedicated connection for pub/sub; waits for reconnection instead of failing commands. */
export const createPubSubClient = () => {
  const client = redis.duplicate({ maxRetriesPerRequest: null });
  client.on('error', (err) => console.error('❌ Redis pub/sub error:', err.message));
  return client;
};

export default redis;
