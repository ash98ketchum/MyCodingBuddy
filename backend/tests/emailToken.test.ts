import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.JWT_SECRET ??= 'test-secret-that-is-long-enough-for-tests';

test('a verification link names its account and works for nothing else', async () => {
    const { generateEmailToken, generateResetToken, generateUserToken, readEmailToken, verifyToken } = await import('../src/utils/jwt');
    const user = { id: 'u1', email: 'a@example.com', role: 'USER', password: null };

    const token = generateEmailToken(user);
    assert.equal(readEmailToken(token)?.userId, 'u1');
    assert.equal(readEmailToken(token)?.email, 'a@example.com');

    assert.throws(() => verifyToken(token));
    assert.equal(readEmailToken(generateUserToken(user)), null);
    assert.equal(readEmailToken(generateResetToken(user)), null);
    assert.equal(readEmailToken('junk'), null);
});
