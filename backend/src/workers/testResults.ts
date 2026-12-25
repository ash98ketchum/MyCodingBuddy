// backend/src/workers/testResults.ts
import { Verdict } from '@prisma/client';
import { JUDGE0_STATUS, Judge0Result } from '@/services/judge0Client.service';
import { JudgeTestCase } from '@/services/problemLoader.service';

export const JUDGE_FAILURE_MESSAGE =
    'The judge could not run your code. This is a problem on our side, not in your solution. Please submit again in a few minutes.';

const HIDDEN_RUNTIME_ERROR = 'Runtime error on a hidden test case';
const OUT_OF_MEMORY = /MemoryError|std::bad_alloc|OutOfMemoryError|heap out of memory/;

/** Trim trailing whitespace/newlines for deterministic comparison */
const normalizeOutput = (s: string | null | undefined): string => {
    if (!s) return '';
    return s
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => line.trimEnd())
        .join('\n')
        .trimEnd();
};

/** Most languages print a list as "[1, 2]", so spacing inside lists is ignored where a list is expected. */
const compactLists = (s: string) => s.replace(/[ \t]*([[\],])[ \t]*/g, '$1');

const isExpectedOutput = (stdout: string | null, expectedOutput: string): boolean => {
    const actual = normalizeOutput(stdout);
    const expected = normalizeOutput(expectedOutput);
    return actual === expected || (expected.startsWith('[') && compactLists(actual) === compactLists(expected));
};

const ranOutOfMemory = (result: Judge0Result, memoryLimitKb: number) =>
    (result.memory ?? 0) >= memoryLimitKb * 0.95 ||
    OUT_OF_MEMORY.test(`${result.stderr ?? ''}${result.message ?? ''}`);

function judgeCase(
    result: Judge0Result,
    label: string,
    memoryLimitKb: number,
    expectedOutput?: string
): { verdict: Verdict; errorMessage: string } {
    const statusId = result.status.id;

    if (statusId === JUDGE0_STATUS.ACCEPTED || statusId === JUDGE0_STATUS.WRONG_ANSWER) {
        const passed =
            expectedOutput === undefined ||
            isExpectedOutput(result.stdout, expectedOutput);
        return passed
            ? { verdict: Verdict.ACCEPTED, errorMessage: '' }
            : { verdict: Verdict.WRONG_ANSWER, errorMessage: `${label} failed` };
    }
    if (statusId === JUDGE0_STATUS.TIME_LIMIT) {
        return { verdict: Verdict.TIME_LIMIT_EXCEEDED, errorMessage: `${label}: Time limit exceeded` };
    }
    if (statusId === JUDGE0_STATUS.COMPILATION_ERROR) {
        return {
            verdict: Verdict.COMPILATION_ERROR,
            errorMessage: result.compile_output || result.stderr || 'Compilation failed',
        };
    }
    if (ranOutOfMemory(result, memoryLimitKb)) {
        return { verdict: Verdict.MEMORY_LIMIT_EXCEEDED, errorMessage: `${label}: Memory limit exceeded` };
    }
    return {
        verdict: Verdict.RUNTIME_ERROR,
        errorMessage: (result.stderr || result.message || result.status.description).trim(),
    };
}

export function evaluateResults(
    results: Judge0Result[],
    testCases: JudgeTestCase[],
    memoryLimitKb: number
) {
    let verdict: Verdict = Verdict.ACCEPTED;
    let errorMessage = '';

    const testResults = results.map((result, i) => {
        const { input, expectedOutput, isSample } = testCases[i];
        const label = `Test case ${i + 1}`;
        const judged = judgeCase(result, label, memoryLimitKb, expectedOutput);

        if (verdict === Verdict.ACCEPTED && judged.verdict !== Verdict.ACCEPTED) {
            verdict = judged.verdict;
            // The program's own error text can echo a hidden input
            errorMessage = !isSample && verdict === Verdict.RUNTIME_ERROR
                ? `${label} (hidden): ${result.status.description}`
                : judged.errorMessage;
        }

        return {
            testCaseNumber: i + 1,
            input,
            expectedOutput,
            actualOutput: result.stdout?.trim() ?? '',
            passed: judged.verdict === Verdict.ACCEPTED,
            isSample,
            executionTime: parseFloat(result.time ?? '0') * 1000 || 0, // ms
            memoryUsed: result.memory ?? 0, // KB
            error: result.stderr || result.message || undefined,
        };
    });

    return { verdict, errorMessage, testResults };
}

export function evaluateCustomRun(result: Judge0Result, input: string, memoryLimitKb: number) {
    const { verdict, errorMessage } = judgeCase(result, 'Custom input', memoryLimitKb);

    return {
        verdict,
        errorMessage,
        testResults: [{
            testCaseNumber: 1,
            input,
            actualOutput: result.stdout ?? '',
            passed: verdict === Verdict.ACCEPTED,
            custom: true,
            executionTime: parseFloat(result.time ?? '0') * 1000 || 0,
            memoryUsed: result.memory ?? 0,
            error: result.stderr || result.message || undefined,
        }],
    };
}

const isVisible = (testResult: any) => testResult.isSample === true || testResult.custom === true;

/**
 * Prepares a submission for an API response. Everything a program printed or read on
 * a non-sample test case is removed unless the viewer is an admin.
 */
export function presentSubmission<T extends Record<string, any>>(submission: T, isAdmin: boolean) {
    const judgeError = submission.errorMessage === JUDGE_FAILURE_MESSAGE;
    const results = submission.testResults;
    const judged = submission.verdict !== Verdict.QUEUED && submission.verdict !== Verdict.PENDING;
    if (isAdmin || !judged) return { ...submission, judgeError };

    const visibleOnly = Array.isArray(results) && results.length > 0 && results.every(isVisible);
    if (visibleOnly) return { ...submission, judgeError };

    const presented: Record<string, any> = { ...submission, judgeError };
    if ('stdout' in presented) presented.stdout = null;
    if ('stderr' in presented) presented.stderr = null;

    if (Array.isArray(results)) {
        presented.testResults = results.map((r: any) => isVisible(r) ? r : {
            testCaseNumber: r.testCaseNumber,
            passed: r.passed,
            executionTime: r.executionTime,
            memoryUsed: r.memoryUsed,
            hidden: true,
        });

        // Rows judged before isSample was recorded hold raw stderr in errorMessage
        const firstFailure = results.find((r: any) => !r.passed);
        if (
            submission.verdict === Verdict.RUNTIME_ERROR &&
            firstFailure && !('isSample' in firstFailure) && !isVisible(firstFailure)
        ) {
            presented.errorMessage = HIDDEN_RUNTIME_ERROR;
        }
    }

    return presented;
}
