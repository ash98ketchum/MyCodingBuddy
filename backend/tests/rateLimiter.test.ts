import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { AddressInfo } from 'node:net';
import { authLimiter, supportLimiter } from '@/middleware/rateLimiter';
import { generateToken } from '@/utils/jwt';

const withServer = async (app: express.Express, run: (url: string) => Promise<void>) => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.close();
  }
};

const bearer = (userId: string) => ({
  authorization: `Bearer ${generateToken({ userId, email: 'a@b.c', role: 'USER' })}`,
});

test('signed-in users on one network have separate quotas, fake tokens share the IP quota', async () => {
  const app = express();
  app.use(supportLimiter, (_req, res) => res.json({}));
  await withServer(app, async (url) => {
    const hit = async (headers: Record<string, string>) => (await fetch(url, { headers })).status;
    for (let i = 0; i < 10; i++) assert.equal(await hit(bearer('one')), 200);
    assert.equal(await hit(bearer('one')), 429);
    assert.equal(await hit(bearer('two')), 200);
    for (let i = 0; i < 10; i++) await hit({ authorization: `Bearer fake${i}` });
    assert.equal(await hit({ authorization: 'Bearer another' }), 429);
  });
});

test('successful logins are not counted, failed ones are', async () => {
  const app = express();
  app.use(authLimiter);
  app.post('/login', (req, res) => res.status(req.query.ok ? 200 : 401).json({}));
  await withServer(app, async (url) => {
    const login = async (query = '') => (await fetch(`${url}/login${query}`, { method: 'POST' })).status;
    for (let i = 0; i < 25; i++) assert.equal(await login('?ok=1'), 200);
    for (let i = 0; i < 20; i++) assert.equal(await login(), 401);
    assert.equal(await login(), 429);
  });
});
