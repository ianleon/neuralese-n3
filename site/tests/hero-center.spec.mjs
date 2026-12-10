import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const cssTrack = 30;

async function geometry(page) {
	return page.evaluate(() => {
		const hero = document.querySelector('.hero');
		const content = hero.querySelector('.hero-content');
		const box = hero.getBoundingClientRect();
		const text = content.getBoundingClientRect();
		const copy = content.querySelector('.intro-copy');
		const probe = document.createElement('span');
		probe.className = 'baseline-probe';
		copy.prepend(probe);
		const firstBaseline = probe.getBoundingClientRect().top + scrollY;
		probe.remove();

		const textNode = copy.lastChild;
		const range = document.createRange();
		range.selectNodeContents(textNode);
		const wrapped = [...range.getClientRects()].map(({ top }) => top);
		return {
			hero: box.height,
			masthead: box.top + scrollY,
			top: text.top - box.top,
			layoutTop: content.offsetTop,
			centerError: text.top + text.height / 2 - (box.top + box.height / 2),
			firstBaseline,
			wrappedOffsets: wrapped.map((y) => y - wrapped[0]),
			animations: content.getAnimations().length,
		};
	});
}

function expectResting(sample, height) {
	expect(sample.hero).toBe(height);
	expect(sample.masthead).toBeGreaterThan(0);
	expect(sample.top).toBe(sample.layoutTop);
	expect(sample.top % cssTrack).toBe(0);
	expect(Math.abs(sample.centerError)).toBeLessThanOrEqual(cssTrack / 2);
	expect(sample.firstBaseline % cssTrack).toBe(0);
	expect(sample.wrappedOffsets.length).toBeGreaterThanOrEqual(1);
	expect(sample.wrappedOffsets.every((offset) => offset % cssTrack === 0)).toBe(true);
	expect(sample.animations).toBe(0);
}

async function ready(page) {
	await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
}

for (const [width, height, expected] of [[1440, 810, 810], [1440, 844, 870], [1440, 880, 900], [1306, 1310, 1320], [390, 844, 870], [320, 760, 780]]) {
	test(`centers the text in the literal hero at ${width} × ${height}`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.setViewportSize({ width, height });
		await page.goto('./?grid=1');
		await ready(page);
		const sample = await geometry(page);
		expectResting(sample, expected);
		await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
		console.log(JSON.stringify({ width, height, ...sample }));
		if (process.env.N3_SCREENSHOTS) {
			await page.screenshot({ path: resolve(process.env.N3_SCREENSHOTS, `center-${width}-${height}.png`) });
		}
	});
}

test('height-only resizing moves the text between exact rows and rebases a live glide', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 810 });
	await page.addInitScript(() => {
		const animate = Element.prototype.animate;
		window.glides = [];
		Element.prototype.animate = function (frames, options) {
			const effect = animate.call(this, frames, options);
			if (this.matches('.hero-content')) {
				const y = () => this.getBoundingClientRect().top - this.parentElement.getBoundingClientRect().top;
				const from = parseFloat(frames[0].translate.slice(2));
				effect.pause();
				effect.currentTime = 0;
				window.glides.push({ effect, y, from, start: y() });
			}
			return effect;
		};
	});
	await page.goto('./?grid=1');
	await ready(page);
	const start = await geometry(page);
	expectResting(start, 810);

	// Freeze the effect clock so a slow CI machine can still inspect the exact
	// intermediate frame and send another resize while the first is in flight.
	await page.setViewportSize({ width: 1440, height: 844 });
	await expect.poll(() => page.evaluate(() => window.glides.length)).toBe(1);
	const halfway = await page.evaluate(() => {
		const { effect, y } = window.glides[0];
		effect.currentTime = 60;
		return y();
	});
	const mid = await geometry(page);
	expect(mid.hero).toBe(870);
	expect(mid.layoutTop % cssTrack).toBe(0);
	expect(halfway).toBeGreaterThan(start.top);
	expect(halfway).toBeLessThan(mid.layoutTop);
	expect(mid.firstBaseline % cssTrack).not.toBe(0);
	expect(mid.wrappedOffsets).toEqual(start.wrappedOffsets);

	await page.setViewportSize({ width: 1440, height: 920 });
	await expect.poll(() => page.evaluate(() => window.glides.length)).toBe(2);
	const rebased = await page.evaluate(() => {
		const { effect, y, start } = window.glides[1];
		effect.currentTime = 75;
		return { start, intermediate: y() };
	});
	expect(rebased.start).toBeCloseTo(halfway, 3);
	expect(rebased.intermediate).toBeGreaterThan(halfway);
	await page.evaluate(() => window.glides[1].effect.finish());
	await expect.poll(async () => (await geometry(page)).animations).toBe(0);
	const settled = await geometry(page);
	expectResting(settled, 930);
	console.log(JSON.stringify({ start, mid, rebased, settled }));

	await page.setViewportSize({ width: 1200, height: 920 });
	await ready(page);
	expect(await page.evaluate(() => window.glides.length)).toBe(2);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 1200, height: 810 });
	await ready(page);
	expectResting(await geometry(page), 810);
	expect(await page.evaluate(() => window.glides.length)).toBe(2);
});

test('setup disclosure expands below a short hero without changing its height or losing focus', async ({ page }) => {
	// Isolate disclosure from the late-arriving WebGL controls and their reserved space.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 320, height: 360 });
	await page.goto('./');
	await ready(page);
	const hero = await geometry(page);
	expect(hero.hero).toBeGreaterThan(360);
	expectResting(hero, hero.hero);
	const setup = page.locator('#setup');
	const closedHeight = (await setup.boundingBox()).height;
	const disclosure = setup.locator('summary');
	await disclosure.focus();
	await page.keyboard.press('Enter');
	await expect(setup.locator('details')).toHaveAttribute('open', '');
	await ready(page);
	const expandedHeight = (await setup.boundingBox()).height;
	expect(expandedHeight).toBeGreaterThan(closedHeight);
	expect((expandedHeight - closedHeight) % cssTrack).toBe(0);
	expect((await geometry(page)).hero).toBe(hero.hero);
	await expect(disclosure).toBeFocused();
	await expect(setup.getByRole('link', { name: 'Download the skill ZIP' })).toBeVisible();
});

test.describe('static hero', () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

	test('rounds the viewport and keeps installation usable without scripts', async ({ page }) => {
		await page.goto('./#install');
		expect((await page.locator('.hero').boundingBox()).height).toBe(870);
		await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
		await expect(page.locator('.hero-art')).toBeVisible();
		await page.locator('.manual-install summary').click();
		await expect(page.getByRole('link', { name: 'Download the skill ZIP' })).toBeVisible();
		await page.setViewportSize({ width: 320, height: 360 });
		const expanded = (await page.locator('.hero').boundingBox()).height;
		expect(expanded).toBeGreaterThanOrEqual(360);
		expect(expanded % cssTrack).toBe(0);
	});
});
