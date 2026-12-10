import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderPage } from '../scripts/markup.mjs';
import { revealFigures } from '../src/figures-reveal.ts';
import { parseWire } from '../src/n3.ts';

test('the fictional pair displays exact UTF-8 byte counts and preserves the handoff details', () => {
	const html = renderPage(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
	const examples = [...html.matchAll(/<dt data-rhythm>(N3|Agent English) · (\d+) bytes<\/dt><dd><pre data-rhythm data-face><code>([^<]*)<\/code>/g)];
	assert.equal(examples.length, 2);
	const [[, , n3Bytes, n3], [, , englishBytes, english]] = examples;

	assert.equal(Number(n3Bytes), Buffer.byteLength(n3, 'utf8'));
	assert.equal(Number(englishBytes), Buffer.byteLength(english, 'utf8'));
	assert.deepEqual([n3Bytes, englishBytes], ['135', '147']);
	assert.match(html, new RegExp(`${n3Bytes} <span>vs</span> <span>${englishBytes}</span>`));
	assert.ok(Buffer.byteLength(n3, 'utf8') > n3.length);
	assert.ok(Buffer.byteLength(english, 'utf8') > english.length);

	const { route, evidence, fields } = parseWire(n3);
	assert.equal(route.code, 'R');
	assert.equal(evidence.code, 'V');
	assert.deepEqual(fields.map(({ tag, value }) => [tag, value]), [
		['a', 'checked fit'],
		['o', 'café sign mockup'],
		['d', 'fits at 320 px'],
		['c', 'simulator only'],
		['p', 'review only, do not publish'],
		['f', 'layout@2'],
		['n', 'Bench reviews next'],
	]);
	assert.equal(english, 'Verified result to lead: Checked the café sign mockup at 320 px (layout@2). Fits, simulator only. Review only, do not publish. Bench reviews next.');
});

test('the observer enhances only intersecting text and stops observing it', () => {
	let deliver;
	const watched = new Set();
	const onScreen = { classList: new Set() };
	const offScreen = { classList: new Set() };
	class Observer {
		constructor(callback) { deliver = callback; }
		observe(element) { watched.add(element); }
		unobserve(element) { watched.delete(element); }
	}

	revealFigures([onScreen, offScreen], Observer);
	assert.deepEqual([...watched], [onScreen, offScreen]);
	deliver([{ target: onScreen, isIntersecting: true }, { target: offScreen, isIntersecting: false }]);
	assert.deepEqual([...onScreen.classList], ['figures-arrived']);
	assert.equal(offScreen.classList.size, 0);
	assert.deepEqual([...watched], [offScreen]);
});

test('unsupported observation leaves the HTML alone', () => {
	const element = { classList: new Set() };
	revealFigures([element]);
	assert.equal(element.classList.size, 0);
});
