import assert from 'node:assert/strict';
import test from 'node:test';
import { browserMotion, controlHeroMotion, loadHeroScene } from '../src/hero-motion.ts';

function fixture({ reduced = false, loadError = false, rendererError = false } = {}) {
	const hero = { dataset: {} };
	const canvas = Object.assign(new EventTarget(), { clientWidth: 640, clientHeight: 480 });
	const button = new EventTarget();
	const label = {};
	const preference = Object.assign(new EventTarget(), { matches: reduced });
	const page = Object.assign(new EventTarget(), { hidden: false });
	const frames = new Map();
	const events = [];
	const scene = {
		resize: (...args) => events.push(['resize', ...args]),
		draw: (seconds) => events.push(['draw', seconds]),
		dispose: () => events.push(['dispose']),
	};
	let show;
	let resize;
	let nextId = 0;
	let resolveLoad;
	let loadCount = 0;
	controlHeroMotion(hero, canvas, button, label, {
		preference, page,
		observeVisibility(element, notify) { assert.equal(element, hero); show = notify; },
		observeSize(element, notify) { assert.equal(element, canvas); resize = notify; },
		requestFrame(callback) { frames.set(++nextId, callback); return nextId; },
		cancelFrame(id) { assert(frames.delete(id)); },
		pixelRatio: () => 2,
		load() {
			loadCount++;
			return new Promise((resolve, reject) => {
				resolveLoad = () => {
					if (loadError) reject(new Error('missing module'));
					else resolve({ createHeroScene(element) {
						assert.equal(element, canvas);
						if (rendererError) throw new Error('missing WebGL');
						return scene;
					} });
				};
			});
		},
	});

	return {
		events, show, resize,
		count: () => loadCount,
		pending: () => frames.size,
		state: () => [hero.dataset.scene, hero.dataset.motion, button.hidden, label.textContent],
		click: () => button.dispatchEvent(new Event('click')),
		lose: () => canvas.dispatchEvent(new Event('webglcontextlost')),
		finishLoad: async () => { resolveLoad(); await Promise.resolve(); },
		tick(time) {
			const [id, callback] = frames.entries().next().value;
			frames.delete(id);
			callback(time);
		},
		reduce(matches) {
			preference.matches = matches;
			preference.dispatchEvent(new Event('change'));
		},
		hide(hidden) {
			page.hidden = hidden;
			page.dispatchEvent(new Event('visibilitychange'));
		},
	};
}

test('starts only in view and allowed, with at most one scheduled frame', async () => {
	const motion = fixture({ reduced: true });
	motion.show(true);
	assert.equal(motion.count(), 0);
	motion.reduce(false);
	motion.show(true);
	assert.equal(motion.count(), 1);
	assert.deepEqual(motion.state(), ['fallback', 'idle', true, 'Pause background']);
	await motion.finishLoad();
	assert.deepEqual(motion.state(), ['webgl', 'playing', false, 'Pause background']);
	assert.deepEqual(motion.events, [['resize', 640, 480, 2], ['draw', 0]]);
	motion.tick(100);
	motion.tick(116);
	motion.tick(2000);
	assert.deepEqual(motion.events.slice(-3), [['draw', 0], ['draw', 0.016], ['draw', 0.08]]);
	assert.equal(motion.pending(), 1);
});

test('defers renderer creation if view or preference changes while loading', async () => {
	const motion = fixture();
	motion.show(true);
	motion.reduce(true);
	await motion.finishLoad();
	assert.deepEqual(motion.events, []);
	motion.show(false);
	motion.reduce(false);
	assert.equal(motion.count(), 1);
	motion.show(true);
	await motion.finishLoad();
	assert.equal(motion.count(), 2);
	assert.deepEqual(motion.events.at(-1), ['draw', 0]);
});

test('pauses in place through hidden tabs, scrolling, resize and preference changes', async () => {
	const motion = fixture();
	motion.show(true);
	await motion.finishLoad();
	motion.tick(0);
	motion.tick(32);
	motion.hide(true);
	assert.equal(motion.pending(), 0);
	assert.deepEqual(motion.state(), ['webgl', 'idle', false, 'Pause background']);
	motion.resize();
	motion.hide(false);
	motion.tick(1300);
	assert.deepEqual(motion.events.slice(-2), [['resize', 640, 480, 2], ['draw', 0.032]]);
	motion.click();
	assert.equal(motion.pending(), 0);
	motion.show(false);
	motion.show(true);
	motion.reduce(true);
	assert.deepEqual(motion.state(), ['fallback', 'paused', true, 'Play background']);
	motion.resize();
	motion.reduce(false);
	assert.deepEqual(motion.state(), ['webgl', 'paused', false, 'Play background']);
	motion.resize();
	assert.deepEqual(motion.events.slice(-2), [['resize', 640, 480, 2], ['draw', 0.032]]);
	motion.click();
	assert.equal(motion.pending(), 1);
});

test('context loss disposes the renderer and permanently reveals the fallback', async () => {
	const motion = fixture();
	motion.show(true);
	await motion.finishLoad();
	motion.lose();
	motion.show(true);
	assert.deepEqual(motion.events.at(-1), ['dispose']);
	assert.equal(motion.pending(), 0);
	assert.equal(motion.count(), 1);
	assert.deepEqual(motion.state(), ['fallback', 'idle', true, 'Pause background']);
});

for (const reason of ['loadError', 'rendererError']) {
	test(`a ${reason} leaves a usable fallback without retrying`, async () => {
		const motion = fixture({ [reason]: true });
		motion.show(true);
		await motion.finishLoad();
		motion.show(true);
		assert.deepEqual(motion.events, []);
		assert.equal(motion.count(), 1);
		assert.equal(motion.pending(), 0);
		assert.deepEqual(motion.state(), ['fallback', 'idle', true, 'Pause background']);
	});
}

test('browser adapter uses native observers, frames, preferences and the lazy module', async (t) => {
	const preference = Object.assign(new EventTarget(), { matches: false });
	const hero = { dataset: {} };
	const canvas = Object.assign(new EventTarget(), { clientWidth: 300, clientHeight: 200 });
	const button = new EventTarget();
	let intersect;
	let resized;
	const requests = [];
	const cancelled = [];
	const sizes = [];
	const browser = {
		document: new EventTarget(),
		matchMedia(query) {
			assert.equal(query, '(prefers-reduced-motion: reduce)');
			return preference;
		},
		IntersectionObserver: class {
			constructor(callback) { intersect = (isIntersecting) => callback([{ isIntersecting }]); }
			observe(element) { assert.equal(element, hero); }
		},
		ResizeObserver: class {
			constructor(callback) { resized = callback; }
			observe(element) { assert.equal(element, canvas); }
		},
		requestAnimationFrame(callback) { requests.push(callback); return requests.length; },
		cancelAnimationFrame(id) { cancelled.push(id); },
		devicePixelRatio: 2,
	};
	for (const [name, value] of Object.entries(browser)) {
		const original = Object.getOwnPropertyDescriptor(globalThis, name);
		Object.defineProperty(globalThis, name, { value, configurable: true });
		t.after(() => {
			if (original) Object.defineProperty(globalThis, name, original);
			else delete globalThis[name];
		});
	}
	const load = async () => ({ createHeroScene: () => ({
		resize: (...size) => sizes.push(size), draw() {}, dispose() {},
	}) });
	controlHeroMotion(hero, canvas, button, {}, browserMotion(load));
	resized();
	intersect(true);
	await Promise.resolve();
	assert.equal(typeof (await loadHeroScene()).createHeroScene, 'function');
	assert.equal(hero.dataset.scene, 'webgl');
	assert.deepEqual(sizes, [[300, 200, 2]]);
	assert.equal(requests.length, 1);
	intersect(false);
	assert.deepEqual(cancelled, [1]);

	controlHeroMotion(hero, canvas, new EventTarget(), {});
});
