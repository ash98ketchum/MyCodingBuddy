import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewView } from '@/utils/views';

test('a visitor counts once a day per discussion', () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(isNewView('maya:1', 0), true);
  assert.equal(isNewView('maya:1', day - 1), false);
  assert.equal(isNewView('maya:2', 0), true);
  assert.equal(isNewView('maya:1', day), true);
});
