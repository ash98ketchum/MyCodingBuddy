import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeTags } from '../src/utils/tags';

test('tags are lowercased, trimmed and listed once', () => {
    assert.equal(normalizeTags('Greedy, , greedy,Dynamic   Programming,,'), 'greedy,dynamic programming');
});

test('missing tags become an empty string', () => {
    assert.equal(normalizeTags(undefined), '');
    assert.equal(normalizeTags(null), '');
    assert.equal(normalizeTags(' , '), '');
});
