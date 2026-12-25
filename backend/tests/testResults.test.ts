import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCustomRun, evaluateResults, JUDGE_FAILURE_MESSAGE, presentSubmission } from '@/workers/testResults';

const LIMIT_KB = 256_000;
const result = (statusId: number, extra: Record<string, any> = {}): any => ({
  status: { id: statusId, description: statusId === 11 ? 'Runtime Error (NZEC)' : 'Other' },
  stdout: '', stderr: '', compile_output: '', message: '', time: '0.01', memory: 1000,
  ...extra,
});
const sample = { input: 'sample-in', expectedOutput: 'sample-out', isSample: true };
const hidden = { input: 'SECRET-in', expectedOutput: 'SECRET-out', isSample: false };

const judged = (results: any[]) => {
  const evaluated = evaluateResults(results, [sample, hidden], LIMIT_KB);
  return { ...evaluated, stdout: results[0].stdout, stderr: 'SECRET-stderr' };
};

test('hidden cases are redacted for users and kept for admins', () => {
  const submission = judged([
    result(3, { stdout: 'sample-out\n' }),
    result(3, { stdout: 'SECRET-actual' }),
  ]);
  assert.equal(submission.verdict, 'WRONG_ANSWER');

  const forUser = presentSubmission(submission, false);
  assert.ok(!JSON.stringify(forUser).includes('SECRET'));
  assert.equal(forUser.testResults[0].input, 'sample-in');
  assert.deepEqual(forUser.testResults[1], {
    testCaseNumber: 2, passed: false, executionTime: 10, memoryUsed: 1000, hidden: true,
  });
  assert.ok(JSON.stringify(presentSubmission(submission, true)).includes('SECRET-actual'));
});

test('a crash on a hidden case does not leak stderr through the error message', () => {
  const submission = judged([
    result(3, { stdout: 'sample-out' }),
    result(11, { stderr: 'ValueError: SECRET-in' }),
  ]);
  assert.equal(submission.verdict, 'RUNTIME_ERROR');
  assert.equal(submission.errorMessage, 'Test case 2 (hidden): Runtime Error (NZEC)');
  assert.ok(!JSON.stringify(presentSubmission(submission, false)).includes('SECRET'));
});

test('rows judged before isSample existed are treated as hidden', () => {
  const legacy = {
    verdict: 'RUNTIME_ERROR',
    errorMessage: 'ValueError: SECRET-in',
    testResults: [{ testCaseNumber: 1, input: 'SECRET-in', expectedOutput: 'SECRET-out', passed: false }],
  };
  assert.ok(!JSON.stringify(presentSubmission(legacy, false)).includes('SECRET'));
});

test('trailing whitespace is ignored and other verdicts are mapped', () => {
  const run = (r: any) => evaluateResults([r], [sample], LIMIT_KB).verdict;
  assert.equal(run(result(3, { stdout: 'sample-out  \r\n\n' })), 'ACCEPTED');
  assert.equal(run(result(5)), 'TIME_LIMIT_EXCEEDED');
  assert.equal(run(result(6)), 'COMPILATION_ERROR');
  assert.equal(run(result(11)), 'RUNTIME_ERROR');
  assert.equal(run(result(11, { memory: 255_900 })), 'MEMORY_LIMIT_EXCEEDED');
  assert.equal(run(result(11, { stderr: 'MemoryError' })), 'MEMORY_LIMIT_EXCEEDED');
});

test('a custom run is accepted on a clean exit and shown to its owner', () => {
  const run = evaluateCustomRun(result(3, { stdout: '42\n' }), 'my input', LIMIT_KB);
  assert.equal(run.verdict, 'ACCEPTED');
  const [entry] = presentSubmission(run, false).testResults;
  assert.equal(entry.input, 'my input');
  assert.equal(entry.actualOutput, '42\n');
  assert.equal(entry.custom, true);
});

test('judge failures are flagged', () => {
  const failed = { verdict: 'RUNTIME_ERROR', errorMessage: JUDGE_FAILURE_MESSAGE, testResults: null };
  assert.equal(presentSubmission(failed, false).judgeError, true);
});

test('spacing is ignored inside expected lists only', () => {
  const verdictFor = (expectedOutput: string, stdout: string) =>
    evaluateResults([result(3, { stdout })], [{ input: '', expectedOutput, isSample: true }], LIMIT_KB).verdict;

  assert.equal(verdictFor('[1,2]', '[1, 2]\n'), 'ACCEPTED');
  assert.equal(verdictFor('[[1,0],[0,1]]', '[[1, 0], [0, 1]]'), 'ACCEPTED');
  assert.equal(verdictFor('[12]', '[1 2]'), 'WRONG_ANSWER');
  assert.equal(verdictFor('[1,2]', '[2, 1]'), 'WRONG_ANSWER');
  assert.equal(verdictFor('1 2', '12'), 'WRONG_ANSWER');
});
