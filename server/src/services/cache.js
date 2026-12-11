import Redis from 'ioredis';
import { env } from '../config/env.js';

// Redis is OPTIONAL. Without REDIS_URL every helper simply calls through.
let client = null;
if (env.redisUrl) {
  client = new Redis(env.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  client.on('error', (e) => console.warn('[redis]', e.message));
}
const ready = () => client && client.status === 'ready';

export async function cached(key, ttlSeconds, compute) {
  if (ready()) {
    try {
      const hit = await client.get(key);
      if (hit) return JSON.parse(hit);
    } catch { /* fall through to compute */ }
  }
  const value = await compute();
  if (ready()) {
    try { await client.set(key, JSON.stringify(value), 'EX', ttlSeconds); } catch { /* ignore */ }
  }
  return value;
}

// Called after ANY change to a group's expenses, settlements or members.
export async function invalidateGroup(groupId) {
  if (!ready()) return;
  try { await client.del(`g:${groupId}:balances`, `g:${groupId}:summary`); } catch { /* ignore */ }
}
