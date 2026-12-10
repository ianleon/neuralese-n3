import assert from 'node:assert/strict';
import test from 'node:test';
import { controlHeroMotion } from '../src/hero-motion.ts';

function motionFixture(initialReduction = false) {
	const hero = { dataset: {} };
	const button = new EventTarget();
	const label = {};
	const preference = Object.assign(new EventTarget(), { matches: initialReduction });
	let observe;
	const Observer = class {
		constructor(notify) { observe = (isIntersecting) => notify([{ isIntersecting }]); }
		observe(target) { assert.equal(target, hero); }
	};
	controlHeroMotion(hero, button, label, preference, Observer);
	return {
		state: () => [hero.dataset.motion, button.hidden, label.textContent],
		show: (visible) => observe(visible),
		click: () => button.dispatchEvent(new Event('click')),
		reduce: (matches) => {
			preference.matches = matches;
			preference.dispatchEvent(new Event('change'));
		},
	};
}

test('motion only runs in view and preserves an explicit pause when returning', () => {
	const motion = motionFixture();
	assert.deepEqual(motion.state(), ['idle', false, 'Pause background']);
	motion.show(true);
	assert.deepEqual(motion.state(), ['playing', false, 'Pause background']);
	motion.click();
	motion.show(false);
	motion.show(true);
	assert.deepEqual(motion.state(), ['paused', false, 'Play background']);
	motion.click();
	assert.deepEqual(motion.state(), ['playing', false, 'Pause background']);
	motion.show(false);
	assert.deepEqual(motion.state(), ['idle', false, 'Pause background']);
});

test('system reduced motion hides the control and preserves a manual pause across preference changes', () => {
	const motion = motionFixture(true);
	motion.show(true);
	assert.deepEqual(motion.state(), ['idle', true, 'Pause background']);
	motion.reduce(false);
	assert.deepEqual(motion.state(), ['playing', false, 'Pause background']);
	motion.click();
	motion.reduce(true);
	assert.deepEqual(motion.state(), ['paused', true, 'Play background']);
	motion.reduce(false);
	assert.deepEqual(motion.state(), ['paused', false, 'Play background']);
});

test('the browser dependency defaults use the reduced motion query and observe the hero', (t) => {
	const preference = Object.assign(new EventTarget(), { matches: true });
	let target;
	const hero = { dataset: {} };
	const button = new EventTarget();
	const browser = {
		matchMedia(query) {
			assert.equal(query, '(prefers-reduced-motion: reduce)');
			return preference;
		},
		IntersectionObserver: class {
			observe(element) { target = element; }
		},
	};
	for (const [name, value] of Object.entries(browser)) {
		const original = Object.getOwnPropertyDescriptor(globalThis, name);
		Object.defineProperty(globalThis, name, { value, configurable: true });
		t.after(() => {
			if (original) Object.defineProperty(globalThis, name, original);
			else delete globalThis[name];
		});
	}
	controlHeroMotion(hero, button, {});
	assert.equal(target, hero);
	assert.equal(button.hidden, true);
});
