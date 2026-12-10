import assert from 'node:assert/strict';
import test from 'node:test';
import { trackPadding } from '../src/baseline-math.ts';

test('the baseline advances without reducing the natural height', () => {
	assert.deepEqual(trackPadding(15, 22), { before: 7, after: 15 });
	assert.deepEqual(trackPadding(59.25, 82.5), { before: 6.75, after: 20.75 });
});

test('an already aligned baseline or bottom takes no extra track', () => {
	assert.deepEqual(trackPadding(22, 44), { before: 0, after: 0 });
	assert.deepEqual(trackPadding(21, 43), { before: 1, after: 0 });
});
