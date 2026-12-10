import assert from 'node:assert/strict';
import test from 'node:test';
import { trackPadding } from '../src/baseline-math.ts';

test('the baseline advances without reducing the natural height', () => {
	assert.deepEqual(trackPadding(15, 30), { before: 15, after: 15 });
	assert.deepEqual(trackPadding(59.25, 82.5), { before: 0.75, after: 6.75 });
});

test('an already aligned baseline or bottom takes no extra track', () => {
	assert.deepEqual(trackPadding(30, 60), { before: 0, after: 0 });
	assert.deepEqual(trackPadding(29, 59), { before: 1, after: 0 });
});
