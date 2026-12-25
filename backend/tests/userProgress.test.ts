import test from 'node:test';
import assert from 'node:assert/strict';
import { currentStreak, ratingAfterSolve, streakAfterSolve } from '@/workers/userProgress';

const at = (iso: string) => new Date(iso);

test('streak starts at 1 on the first solve', () => {
  assert.equal(streakAfterSolve(null, null, at('2026-01-10T10:00:00Z')), 1);
});

test('several solves on one day count once', () => {
  assert.equal(streakAfterSolve(3, at('2026-01-10T00:01:00Z'), at('2026-01-10T23:59:00Z')), 3);
});

test('streak grows on the next calendar day, even minutes later', () => {
  assert.equal(streakAfterSolve(3, at('2026-01-10T23:59:00Z'), at('2026-01-11T00:01:00Z')), 4);
});

test('a missed day restarts the streak', () => {
  assert.equal(streakAfterSolve(3, at('2026-01-10T23:59:00Z'), at('2026-01-12T00:01:00Z')), 1);
});

test('an older submission judged late does not change the streak', () => {
  assert.equal(streakAfterSolve(3, at('2026-01-10T10:00:00Z'), at('2026-01-08T10:00:00Z')), 3);
});

test('rating starts from 1200 and harder problems are worth more', () => {
  assert.equal(ratingAfterSolve(null, 1200), 1216);
  assert.ok(ratingAfterSolve(1200, 1600) > ratingAfterSolve(1200, 1200));
  assert.ok(ratingAfterSolve(1200, 800) >= 1200);
});

test('a streak lasts until a whole day passes without a solve', () => {
  const solved = at('2026-01-10T10:00:00Z');
  assert.equal(currentStreak(4, solved, at('2026-01-11T23:59:00Z')), 4);
  assert.equal(currentStreak(4, solved, at('2026-01-12T00:01:00Z')), 0);
  assert.equal(currentStreak(null, null), 0);
});
