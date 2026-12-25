// backend/prisma/problem-metadata.ts
// Curated data for the folders in backend/problems, which hold only statements and test cases
import { Difficulty } from '@prisma/client';

interface ProblemMetadata {
    difficulty: Difficulty;
    rating: number;
    tags: string[];
    explanation?: string;
}

const easy = (rating: number, ...tags: string[]): ProblemMetadata => ({ difficulty: 'EASY', rating, tags });
const medium = (rating: number, ...tags: string[]): ProblemMetadata => ({ difficulty: 'MEDIUM', rating, tags });
const hard = (rating: number, ...tags: string[]): ProblemMetadata => ({ difficulty: 'HARD', rating, tags });

export const problemMetadata: Record<string, ProblemMetadata> = {
    'add-two-numbers': {
        ...medium(1400, 'Linked List', 'Math', 'Recursion'),
        explanation: 'Because 342 + 465 = 807.',
    },
    'aggressive-cows': medium(1600, 'Array', 'Binary Search', 'Greedy', 'Sorting'),
    'allocate-minimum-pages': hard(1700, 'Array', 'Binary Search', 'Greedy'),
    'best-time-to-buy-and-sell-stock': easy(1100, 'Array', 'Dynamic Programming'),
    'board-moves': easy(1000, 'Math'),
    'calculating-function': easy(800, 'Math'),
    'capacity-to-ship-packages-within-d-days': medium(1500, 'Array', 'Binary Search', 'Greedy'),
    'car-pooling': medium(1400, 'Array', 'Prefix Sum', 'Sorting'),
    'continuous-subarray-sum': medium(1550, 'Array', 'Hash Table', 'Prefix Sum', 'Math'),
    'count-digits': easy(800, 'Math'),
    'count-number-of-nice-subarrays': medium(1600, 'Array', 'Hash Table', 'Prefix Sum', 'Sliding Window'),
    'count-primes': medium(1350, 'Array', 'Math', 'Number Theory'),
    'counting-bits': easy(1100, 'Bit Manipulation', 'Dynamic Programming'),
    'domino-piling': easy(800, 'Greedy', 'Math'),
    'factorial-trailing-zeroes': medium(1250, 'Math'),
    'fence': easy(1100, 'Array', 'Sliding Window', 'Prefix Sum'),
    'fibonacci-number': easy(800, 'Math', 'Dynamic Programming', 'Recursion'),
    'find-first-and-last-position-of-element-in-sorted-array': medium(1400, 'Array', 'Binary Search'),
    'find-greatest-common-divisor-of-array': easy(900, 'Array', 'Math', 'Number Theory'),
    'find-peak-element': medium(1400, 'Array', 'Binary Search'),
    'find-pivot-index': easy(1050, 'Array', 'Prefix Sum'),
    'find-the-duplicate-number': medium(1500, 'Array', 'Two Pointers', 'Binary Search'),
    'fruit-into-baskets': medium(1450, 'Array', 'Hash Table', 'Sliding Window'),
    'gravity-flip': easy(900, 'Array', 'Sorting', 'Greedy'),
    'ilya-and-queries': easy(1100, 'String', 'Prefix Sum'),
    'k-th-not-divisible-by-n': easy(1200, 'Math', 'Binary Search'),
    'kana-and-dragon-quest-game': easy(900, 'Math', 'Greedy'),
    'koko-eating-bananas': medium(1450, 'Array', 'Binary Search'),
    'kuriyama-mirais-stones': easy(1200, 'Array', 'Prefix Sum', 'Sorting'),
    'lcm-of-two-number': easy(850, 'Math', 'Number Theory'),
    'longest-consecutive-sequence': medium(1450, 'Array', 'Hash Table'),
    'longest-palindromic-substring': {
        ...medium(1500, 'String', 'Dynamic Programming'),
        explanation: '"aba" is equally long, but "bab" starts first.',
    },
    'longest-repeating-character-replacement': medium(1550, 'Hash Table', 'String', 'Sliding Window'),
    'longest-substring-without-repeating-characters': {
        ...medium(1450, 'Hash Table', 'String', 'Sliding Window'),
        explanation: 'The answer is "abc", with the length of 3.',
    },
    'majority-element': easy(1050, 'Array', 'Hash Table', 'Sorting'),
    'maximum-subarray': medium(1300, 'Array', 'Dynamic Programming', 'Divide and Conquer'),
    'median-of-two-sorted-arrays': {
        ...hard(1800, 'Array', 'Binary Search', 'Divide and Conquer'),
        explanation: 'Merged array = [1,2,3] and median is 2.',
    },
    'minimum-window-substring': hard(1850, 'Hash Table', 'String', 'Sliding Window'),
    'missing-number': easy(950, 'Array', 'Math', 'Bit Manipulation'),
    'move-zeroes': easy(1000, 'Array', 'Two Pointers'),
    'multiply-by-2-divide-by-6': easy(900, 'Math'),
    'number-of-substrings-containing-all-three-characters': medium(1500, 'String', 'Sliding Window'),
    'palindrome-number': easy(850, 'Math'),
    'pow-x-n': medium(1400, 'Math', 'Recursion'),
    'power-of-two': easy(850, 'Math', 'Bit Manipulation'),
    'puzzles': easy(900, 'Array', 'Greedy', 'Sorting'),
    'radio-station': easy(900, 'String', 'Hash Table'),
    'range-sum-query-2d-immutable': medium(1450, 'Array', 'Matrix', 'Prefix Sum'),
    'range-sum-query-immutable': easy(1000, 'Array', 'Prefix Sum'),
    'remove-duplicates-from-sorted-array': easy(950, 'Array', 'Two Pointers'),
    'restoring-three-numbers': easy(800, 'Math'),
    'reverse-an-array': easy(800, 'Array', 'Two Pointers', 'Recursion'),
    'reverse-integer': medium(1200, 'Math'),
    'search-in-rotated-sorted-array': medium(1500, 'Array', 'Binary Search'),
    'sereja-and-suffixes': easy(1100, 'Array', 'Hash Table', 'Dynamic Programming'),
    'set-matrix-zeroes': medium(1350, 'Array', 'Matrix', 'Hash Table'),
    'single-number': easy(950, 'Array', 'Bit Manipulation'),
    'sort-colors': medium(1300, 'Array', 'Two Pointers', 'Sorting'),
    'string-rotation-game': easy(1000, 'String', 'Greedy'),
    'subarray-sum-equals-k': medium(1500, 'Array', 'Hash Table', 'Prefix Sum'),
    'subarray-sums-divisible-by-k': medium(1550, 'Array', 'Hash Table', 'Prefix Sum'),
    'subarrays-with-k-different-integers': hard(1900, 'Array', 'Hash Table', 'Sliding Window'),
    'ternary-string': easy(1200, 'String', 'Two Pointers', 'Sliding Window'),
    'top-k-frequent-elements': medium(1400, 'Array', 'Hash Table', 'Heap', 'Sorting'),
    'twins': easy(900, 'Array', 'Greedy', 'Sorting'),
    'two-sum': {
        ...easy(1000, 'Array', 'Hash Table'),
        explanation: 'Because nums[0] + nums[1] == 9, we return [0, 1].',
    },
    'vanya-and-lanterns': easy(1200, 'Array', 'Sorting', 'Binary Search'),
    'watermelon': easy(800, 'Math'),
    'worms': easy(1200, 'Array', 'Binary Search', 'Prefix Sum'),
};
