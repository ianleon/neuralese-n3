import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const [, script] = html.match(/<script>([^<]+)<\/script>/);

test('the early guide script is permitted by its exact CSP hash', () => {
	const digest = createHash('sha256').update(script).digest('base64');
	assert.ok(html.includes(`script-src 'self' 'sha256-${digest}'`));
});

test('the guide switches on only for grid=1', () => {
	for (const [search, enabled] of [
		['', false], ['?grid', false], ['?grid=0', false], ['?grid=true', false],
		['?other=1', false], ['?grid=1', true], ['?other=0&grid=1', true],
	]) {
		const dataset = {};
		runInNewContext(script, { URLSearchParams, location: { search }, document: { documentElement: { dataset } } });
		assert.equal(Object.hasOwn(dataset, 'baselineGrid'), enabled, search);
	}
});
