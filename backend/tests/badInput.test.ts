import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { createServer, Server } from 'node:http';

// Nothing listens on this port, so every query fails the way a database outage would
process.env.DATABASE_URL = 'postgresql://nobody@127.0.0.1:1/none?connect_timeout=1';
process.env.REDIS_DISABLED = 'true';
process.env.NODE_ENV = 'test';

let server: Server;
let baseUrl: string;
let token: string;

before(async () => {
  const express = require('express');
  const { default: submissionRoutes } = require('@/routes/submission.routes');
  const { default: problemRoutes } = require('@/routes/problem.routes');
  const { default: adminRoutes } = require('@/routes/admin.routes');
  const { errorHandler } = require('@/middleware/error');
  const { generateToken } = require('@/utils/jwt');

  const app = express();
  app.use(express.json());
  app.use('/submissions', submissionRoutes);
  app.use('/problems', problemRoutes);
  app.use('/admin', adminRoutes);
  app.use(errorHandler);

  token = generateToken({ userId: 'u1', email: 'a@example.com', role: 'ADMIN' });
  server = createServer(app).listen(0);
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => server.close());

const call = async (method: string, path: string, body?: string, auth = true) => {
  const res = await fetch(baseUrl + path, {
    method,
    body,
    headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: `Bearer ${token}` }) },
  });
  return res.status;
};

const PROBLEM_ID = 'cjld2cjxh0000qzrmn831i7rn';
const submit = (extra: object) =>
  call('POST', '/submissions', JSON.stringify({ problemId: PROBLEM_ID, code: 'x', language: 'C', ...extra }));

test('invalid submissions are rejected with 400', async () => {
  assert.equal(await call('POST', '/submissions', '{bad json'), 400);
  assert.equal(await call('POST', '/submissions', '{}'), 400);
  assert.equal(await submit({ language: 'COBOL' }), 400);
  assert.equal(await submit({ problemId: 'nope' }), 400);
  assert.equal(await submit({ customInput: '1' }), 400);
  assert.equal(await submit({ sampleOnly: true, customInput: 'é'.repeat(40_000) }), 400);
});

test('invalid admin input is rejected with 400', async () => {
  assert.equal(await call('POST', '/problems', '{}'), 400);
  assert.equal(await call('PUT', '/problems/x', '{"difficulty":"IMPOSSIBLE"}'), 400);
  assert.equal(await call('PUT', '/admin/users/x', '{"role":"KING"}'), 400);
  assert.equal(await call('GET', '/admin/submissions?verdict=NOPE'), 400);
});

test('submission status needs a token', async () => {
  assert.equal(await call('GET', '/submissions/x/status', undefined, false), 401);
});

test('database errors become 500 responses instead of crashing the process', async () => {
  for (const path of ['/submissions/my?page=0', '/submissions/x/status', '/submissions/leaderboard?limit=abc', '/problems', '/problems/x', '/admin/dashboard']) {
    assert.equal(await call('GET', path), 500, path);
  }
});

test('pagination is clamped', async () => {
  const { parsePagination } = require('@/middleware/pagination');
  assert.deepEqual(parsePagination({ page: '0', limit: '-5' }, 20), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(parsePagination({ page: 'abc', limit: 'NaN' }, 20), { page: 1, limit: 20, skip: 0 });
  assert.deepEqual(parsePagination({ page: '3', limit: '99999' }, 20), { page: 3, limit: 100, skip: 200 });
});
