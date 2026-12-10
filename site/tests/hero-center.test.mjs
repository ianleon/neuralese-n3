import assert from 'node:assert/strict';
import test from 'node:test';
import { centerHero } from '../src/hero-center.ts';

test('centers on the baseline schedule and rebases height-only motion at its visible position', (t) => {
	const preference = new EventTarget();
	preference.matches = false;
	let offset = 0;
	let starts = 0;
	let cancels = 0;
	let from;
	const style = new Map();
	const hero = {
		style: { setProperty: (key, value) => style.set(key, value) },
		dataset: {},
		getBoundingClientRect: () => ({ top: 90 }),
	};
	const content = {
		offsetTop: 180,
		getBoundingClientRect: () => ({ height: 450, top: 90 + content.offsetTop + offset }),
		animate(keyframes, options) {
			starts++;
			from = parseFloat(keyframes[0].translate.slice(2));
			offset = from;
			assert.deepEqual(keyframes[1], { translate: '0 0' });
			assert.equal(options.duration, 160);
			return { cancel() { offset = 0; cancels++; } };
		},
	};
	const viewport = { innerWidth: 1440, innerHeight: 810 };
	Object.assign(globalThis, { window: viewport, matchMedia: () => preference });
	t.after(() => {
		delete globalThis.window;
		delete globalThis.matchMedia;
	});
	const layout = centerHero(hero, content);
	layout();
	assert.deepEqual([...style], [['--hero-content-size', '450px']]);
	assert.equal(hero.dataset.centered, '');
	assert.equal(starts, 0);

	viewport.innerHeight = 844;
	content.offsetTop += 30;
	layout();
	assert.equal(from, -30);
	assert.equal(starts, 1);
	layout();
	assert.equal(cancels, 0);

	offset = -9;
	viewport.innerHeight = 880;
	content.offsetTop += 30;
	layout();
	assert.equal(from, -39);
	assert.equal(starts, 2);

	viewport.innerHeight = 844;
	content.offsetTop -= 30;
	offset = -30;
	layout();
	assert.equal(starts, 2);

	content.offsetTop -= 30;
	layout();
	assert.equal(starts, 2);

	viewport.innerHeight = 880;
	content.offsetTop += 30;
	layout();
	assert.equal(starts, 3);
	viewport.innerWidth = 1230;
	content.offsetTop += 30;
	layout();
	assert.equal(starts, 3);
	assert.equal(offset, 0);

	viewport.innerHeight = 960;
	content.offsetTop += 60;
	layout();
	assert.equal(starts, 4);
	preference.matches = true;
	preference.dispatchEvent(new Event('change'));
	assert.equal(offset, 0);
	viewport.innerHeight = 670;
	content.offsetTop -= 180;
	layout();
	assert.equal(starts, 4);
});
