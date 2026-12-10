import assert from 'node:assert/strict';
import test from 'node:test';
import { startBaselineLayout } from '../src/baseline-layout.ts';

function mockElement({ top = 0, height = 30, baseline = 23, hidden = false, display = 'block', peers = [] } = {}) {
	const padding = new Map();
	return {
		display, padding,
		style: { setProperty: (name, value) => padding.set(name, value) },
		getBoundingClientRect: () => ({ top, height }),
		querySelector: () => peers[0],
		querySelectorAll: () => peers,
		prepend(probe) {
			probe.getClientRects = () => hidden ? [] : [{}];
			probe.getBoundingClientRect = () => ({ top: baseline });
		},
	};
}

function mockBrowser(t) {
	const frames = [];
	const events = new Map();
	const observed = [];
	const nodes = [];
	const watch = (target, settings) => observed.push({ target, settings });
	const body = { append: (node) => nodes.push(node) };
	let probes = 0;
	let resolveFonts;
	const ready = new Promise((resolve) => { resolveFonts = resolve; });
	const listen = (event, callback, capture) => events.set(event, { callback, capture });
	const browser = {
		document: {
			body,
			fonts: { ready, addEventListener: listen },
			createElement: () => ({ setAttribute() {}, remove: () => { probes++; } }),
		},
		window: { addEventListener: listen },
		requestAnimationFrame: (callback) => frames.push(callback),
		getComputedStyle: (node) => ({ display: node.display }),
		MutationObserver: class {
			constructor(callback) { this.callback = callback; }
			observe(target, settings) { watch(target, settings); }
		},
		ResizeObserver: class {
			observe(target) { watch(target); }
		},
	};

	for (const [name, value] of Object.entries(browser)) {
		const previous = Object.getOwnPropertyDescriptor(globalThis, name);
		Object.defineProperty(globalThis, name, { configurable: true, value });
		t.after(() => {
			if (previous) Object.defineProperty(globalThis, name, previous);
			else delete globalThis[name];
		});
	}
	return { frames, events, observed, nodes, listen, resolveFonts, probeCount: () => probes };
}

test('calibrates native rows and stacked peers, ignores hidden content, and batches refreshes', async (t) => {
	const browser = mockBrowser(t);
	const solo = mockElement({ top: 30, baseline: 50 });
	const shared = mockElement({ top: 60, height: 61, peers: [mockElement({ baseline: 102 })] });
	const stacked = mockElement({ display: 'contents', peers: [mockElement(), mockElement({ top: 90, baseline: 120 })] });
	const hidden = mockElement({ hidden: true });
	const motion = {};
	const root = {
		dataset: {},
		querySelectorAll: () => [solo, shared, stacked, hidden],
		querySelector: () => motion,
		addEventListener: browser.listen,
	};
	const padding = (box) => [...box.padding.values()];
	let layouts = 0;
	const schedule = startBaselineLayout(root, () => { layouts++; });
	assert.equal(layouts, 1);
	assert.deepEqual(padding(solo), ['10px', '20px']);
	assert.deepEqual(padding(shared), ['18px', '11px']);
	assert.deepEqual(padding(stacked.querySelectorAll()[0]), ['7px', '23px']);
	assert.deepEqual(padding(stacked.querySelectorAll()[1]), ['0px', '0px']);
	assert.deepEqual(padding(hidden), ['0px', '0px']);
	assert.equal(browser.probeCount(), 5);
	assert.equal(root.dataset.rhythmReady, '');
	assert.equal(browser.nodes[0].className, 'baseline-scale');
	assert.deepEqual(browser.observed, [
		{ target: motion, settings: { attributeFilter: ['hidden'] } },
		{ target: browser.nodes[0], settings: undefined },
	]);

	assert.equal(browser.events.get('toggle').capture, true);
	for (const { callback } of browser.events.values()) callback();
	schedule();
	browser.resolveFonts();
	await Promise.resolve();
	assert.equal(browser.frames.length, 1);
	assert.equal(root.dataset.rhythmReady, undefined);
	browser.frames.shift()();
	assert.equal(browser.probeCount(), 10);
	assert.equal(layouts, 2);

	schedule();
	assert.equal(browser.frames.length, 1);
	browser.frames.shift()();

	startBaselineLayout({ ...root, querySelector: () => undefined, querySelectorAll: () => [] });
	assert.equal(browser.observed.length, 3);
});
