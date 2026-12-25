import test from 'node:test';
import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';

process.env.DATABASE_URL = 'postgresql://nobody@127.0.0.1:1/none?connect_timeout=1';
process.env.REDIS_DISABLED = 'true';
process.env.NODE_ENV = 'test';
process.env.GOOGLE_CLIENT_ID = 'test-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
process.env.GITHUB_CLIENT_ID = 'test-id';
process.env.GITHUB_CLIENT_SECRET = '';

test('a sign-in option is offered only when both of its keys are set', async () => {
  const app = require('express')();
  app.use('/auth', require('@/routes/auth.routes').default);
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/auth/providers`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: { google: true, github: false } });
  } finally {
    server.close();
  }
});
