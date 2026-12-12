import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGES } from './stages.ts';

test('pipeline has the eight SPEC §4 stages in order', () => {
  assert.deepEqual(STAGES.map((s) => s.n), [1, 2, 3, 4, 5, 6, 7, 8]);
});
