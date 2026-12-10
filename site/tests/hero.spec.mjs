import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const hero = (page) => page.locator('.hero');
const canvas = (page) => page.locator('.hero-scene');
const fallback = (page) => page.locator('.hero-art');
const pause = (page) => page.getByRole('button', { name: 'Pause background' });
const play = (page) => page.getByRole('button', { name: 'Play background' });

// Opt in only in the pixel tests. Production uses the default, transient buffer.
async function keepPixels(page) {
	await page.addInitScript(() => {
		const getContext = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, options) {
			return getContext.call(this, type, this.matches('.hero-scene') && type === 'webgl2'
				? { ...options, preserveDrawingBuffer: true }
				: options);
		};
	});
}

const frame = (page) => canvas(page).evaluate((element) => element.toDataURL());

async function inspectPixels(page) {
	await expect(hero(page)).toHaveAttribute('data-scene', 'webgl');
	await expect(fallback(page)).toBeHidden();
	const pixels = await canvas(page).evaluate((element) => {
		const gl = element.getContext('webgl2');
		const data = new Uint8Array(element.width * element.height * 4);
		gl.readPixels(0, 0, element.width, element.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
		let cyan = 0;
		let amber = 0;
		let cutEdge = 0;
		const pixelCount = element.width * element.height;
		for (let i = 0; i < data.length; i += 4) {
			const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
			if (a > 96 && b > 90 && g > r + 36) {
				cyan++;
				if (i / 4 % element.width > element.width * 0.97) cutEdge++;
			}
			if (a > 96 && r > 110 && r > b + 36) amber++;
		}
		return { cyan: cyan / pixelCount, cutEdge: cutEdge / pixelCount, amber, ratio: element.width / element.clientWidth };
	});
	expect(pixels.cyan).toBeGreaterThan(0.08);
	expect(pixels.cutEdge).toBeGreaterThan(0.001);
	expect(pixels.amber).toBeGreaterThan(18);
	expect(pixels.ratio).toBeLessThanOrEqual(1.5);
	return pixels;
}

async function inspectLayout(page) {
	const { width } = page.viewportSize();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('NEURALESE N3');
	await expect(page.locator('#title')).toHaveCSS('font-weight', '520');
	await expect(page.locator('#title span')).toHaveCSS('color', 'rgb(255, 156, 85)');
	await expect(page.getByText('A structured language for agents. A readable trail for people.')).toBeVisible();
	await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole('button', { name: 'Copy command' })).toBeInViewport({ ratio: 1 });
}

async function capture(page, name) {
	if (process.env.N3_HERO_CAPTURES) {
		await page.screenshot({ path: resolve(process.env.N3_HERO_CAPTURES, name), scale: 'css' });
	}
}

test('desktop WebGL draws animated facets, freezes on keyboard pause and stops out of view', async ({ page }) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.setViewportSize({ width: 1440, height: 810 });
	await keepPixels(page);
	await page.goto('./');
	await inspectLayout(page);
	const art = await canvas(page).boundingBox();
	expect(art.x).toBe(0);
	expect(art.width).toBe(1440);
	expect(art.height).toBeGreaterThan(660);
	await inspectPixels(page);
	const initial = await frame(page);
	await expect.poll(() => frame(page), { timeout: 2000 }).not.toBe(initial);
	await capture(page, 'n3-hero-desktop.png');

	await pause(page).focus();
	await page.keyboard.press('Space');
	await expect(play(page)).toBeFocused();
	const still = await frame(page);
	await page.waitForTimeout(160);
	expect(await frame(page)).toBe(still);
	await page.locator('#trace').evaluate((section) => section.scrollIntoView());
	await page.evaluate(() => window.scrollTo(0, 0));
	await expect(play(page)).toBeVisible();
	await play(page).click();
	await expect.poll(() => frame(page)).not.toBe(still);
	await page.locator('#trace').evaluate((section) => section.scrollIntoView());
	await expect(hero(page)).toHaveAttribute('data-motion', 'idle');
	const offscreen = await frame(page);
	await page.waitForTimeout(160);
	expect(await frame(page)).toBe(offscreen);
	await page.evaluate(() => window.scrollTo(0, 0));
	await expect.poll(() => frame(page)).not.toBe(offscreen);
	expect(errors).toEqual([]);
});

test('reduced motion keeps the still and does not request the scene until enabled', async ({ page }) => {
	const sceneRequests = [];
	page.on('request', (request) => {
		if (/\/assets\/scene-.*\.js$/.test(request.url())) sceneRequests.push(request.url());
	});
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('./');
	await expect(page.locator('#graph canvas')).toBeVisible();
	await expect(fallback(page)).toBeVisible();
	await expect(canvas(page)).toBeHidden();
	await expect(pause(page)).toBeHidden();
	expect(sceneRequests).toEqual([]);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(pause(page)).toBeVisible();
	expect(sceneRequests).toHaveLength(1);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(fallback(page)).toBeVisible();
	await expect(canvas(page)).toBeHidden();
	await expect(pause(page)).toBeHidden();
});

test('missing WebGL retains static art, install and graph', async ({ page }) => {
	await page.addInitScript(() => {
		const getContext = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (type, options) {
			return type === 'webgl2' ? null : getContext.call(this, type, options);
		};
	});
	await page.goto('./');
	await expect(page.locator('#graph canvas')).toBeVisible();
	await expect(fallback(page)).toBeVisible();
	await expect(canvas(page)).toBeHidden();
	await expect(pause(page)).toBeHidden();
	await inspectLayout(page);
});

test('real context loss returns to the SVG instead of leaving an empty stage', async ({ page }) => {
	await page.goto('./');
	await expect(pause(page)).toBeVisible();
	await canvas(page).evaluate((element) => {
		element.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
	});
	await expect(fallback(page)).toBeVisible();
	await expect(canvas(page)).toBeHidden();
	await expect(pause(page)).toBeHidden();
});

test.describe('phone hero', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

	test('animated art stays below the install card without sharing text space', async ({ page }) => {
		await keepPixels(page);
		await page.goto('./');
		await inspectLayout(page);
		await inspectPixels(page);
		const install = await page.locator('.install').boundingBox();
		const art = await canvas(page).boundingBox();
		expect(art.y).toBeGreaterThan(install.y + install.height);
		const initial = await frame(page);
		await expect.poll(() => frame(page), { timeout: 2000 }).not.toBe(initial);
		await expect(pause(page)).toBeInViewport({ ratio: 1 });
		await capture(page, 'n3-hero-phone.png');
		await page.setViewportSize({ width: 320, height: 300 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
		await page.locator('#install-command').scrollIntoViewIfNeeded();
		await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
		await pause(page).scrollIntoViewIfNeeded();
		await expect(pause(page)).toBeInViewport({ ratio: 1 });
	});
});
