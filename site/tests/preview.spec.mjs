import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const graph = '#graph[data-ready="true"]';
const selectedCard = '.handoff:not([hidden])';
const installCommand = 'gh skill install ianleon/neuralese-n3 neuralese-n3@v1.0.0 --agent codex';
const release = 'https://github.com/ianleon/neuralese-n3/releases';

async function expectInstallAboveFold(page) {
	await expect(page.getByRole('heading', { name: 'Install for Codex' })).toBeInViewport({ ratio: 1 });
	await expect(page.locator('#install-command')).toHaveText(installCommand);
	await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole('button', { name: 'Copy command' })).toBeInViewport({ ratio: 1 });
}

async function expectManualInstall(page) {
	await page.getByText('Install manually', { exact: true }).click();
	await expect(page.getByRole('link', { name: 'Download the skill ZIP' }))
		.toHaveAttribute('href', release + '/download/v1.0.0/neuralese-n3.zip');
	await expect(page.getByRole('link', { name: 'release', exact: true }))
		.toHaveAttribute('href', release + '/tag/v1.0.0');
}

async function saveScreenshot(page, name) {
	if (process.env.N3_SCREENSHOTS) {
		await page.screenshot({ path: resolve(process.env.N3_SCREENSHOTS, name), fullPage: false });
	}
}

async function expectSelection(page, id, title, header) {
	await expect(page.locator('[data-event][aria-current="true"]')).toHaveAttribute('data-event', id);
	await expect(page.locator(selectedCard)).toHaveCount(1);
	await expect(page.locator(selectedCard).getByRole('heading')).toHaveText(title);
	await expect(page.locator(`${selectedCard} pre`)).toContainText(header);
}

test('desktop canvas and native list stay in sync with only local requests', async ({ page, context }) => {
	const requests = new Set();
	const errors = [];
	page.on('request', (request) => requests.add(new URL(request.url()).origin));
	page.on('pageerror', (error) => errors.push(error.message));
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('./');
	await expect(page.locator(graph).locator('canvas')).toBeVisible();
	await expect(page.locator(graph)).toHaveAttribute('data-motion', 'reduced');
	await expectSelection(page, '01', 'Bench → Fold', 'N3 LV');
	const canvas = page.locator(graph).locator('canvas');
	const frame = () => canvas.evaluate((element) => element.toDataURL());
	const stillFrame = await frame();
	await expect.poll(frame).toBe(stillFrame);
	await expectInstallAboveFold(page);
	await saveScreenshot(page, 'desktop.png');
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.getByRole('button', { name: 'Copy command' }).click();
	await expect(page.locator('#copy-status')).toHaveText('Command copied.');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(installCommand);
	await expectManualInstall(page);
	await page.getByRole('link', { name: 'Try the graph' }).click();
	await expect(page).toHaveURL(/#trace$/);

	// The desktop layout settles before display. Click the visible Spool disk,
	// then the curved Fold-to-Gauge edge, without synthetic selection handlers.
	const { x, y, width, height } = await page.locator(graph).boundingBox();
	await page.mouse.move(x + width * 0.19, y + height * 0.57);
	await expect(page.locator('.float-tooltip-kap')).toHaveText('Spool');
	await page.mouse.down();
	await page.mouse.up();
	await expectSelection(page, '04', 'Spool → Bench', 'N3 XM');
	await expect(page.locator('[data-agent="spool"]')).toHaveAttribute('aria-current', 'true');

	await page.mouse.move(x + width * 0.687, y + height * 0.646);
	await expect(page.locator('.float-tooltip-kap')).toHaveText('Fold → Gauge · N3 PC');
	await page.mouse.down();
	await page.mouse.up();
	await expectSelection(page, '02', 'Fold → Gauge', 'N3 PC');
	await expect(page.locator('[data-agent][aria-current]')).toHaveCount(0);

	await page.locator('[data-event="03"]').focus();
	await page.keyboard.press('Enter');
	await expectSelection(page, '03', 'Gauge → Bench', 'N3 RV');
	await expect(page.locator(selectedCard)).toBeFocused();
	await page.locator('[data-agent="fold"]').click();
	await expectSelection(page, '02', 'Fold → Gauge', 'N3 PC');
	await expect(page.locator('[data-agent="fold"]')).toHaveAttribute('aria-current', 'true');

	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(page.locator(graph)).toHaveAttribute('data-motion', 'standard');
	const movingFrame = await frame();
	await expect.poll(frame).not.toBe(movingFrame);
	expect(errors).toEqual([]);
	expect([...requests]).toEqual([new URL(page.url()).origin]);
});

test.describe('small touch viewport', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });

	test('fits the screen, links to the inspector and explains malformed wire', async ({ page, context }) => {
		await page.goto('./');
		await expect(page.locator(graph).locator('canvas')).toBeVisible();
		await expectSelection(page, '01', 'Bench → Fold', 'N3 LV');
		await expectInstallAboveFold(page);
		await saveScreenshot(page, 'mobile.png');
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.getByRole('button', { name: 'Copy command' }).tap();
		await expect(page.locator('#copy-status')).toHaveText('Command copied.');
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(installCommand);
		await page.evaluate(() => {
			Object.defineProperty(navigator, 'clipboard', {
				value: { writeText: () => Promise.reject(new Error('Denied for this test')) },
			});
		});
		await page.getByRole('button', { name: 'Copy command' }).tap();
		await expect(page.locator('#copy-status')).toHaveText('Command selected. Copy it manually.');
		expect(await page.evaluate(() => getSelection().toString())).toBe(installCommand);
		await expectManualInstall(page);
		await page.getByRole('link', { name: 'Try the graph' }).tap();
		await expect(page).toHaveURL(/#trace$/);

		const { x, y, width, height } = await page.locator(graph).boundingBox();
		await expect(async () => {
			await page.touchscreen.tap(x + width * 0.16, y + height * 0.57);
			await expect(page.locator('[data-event="04"]')).toHaveAttribute('aria-current', 'true', { timeout: 250 });
		}).toPass({ timeout: 3000 });
		await expectSelection(page, '04', 'Spool → Bench', 'N3 XM');
		await page.getByRole('link', { name: 'Read selected handoff' }).tap();
		await expect(page.locator(selectedCard)).toBeFocused();
		await expect(page.locator(selectedCard).getByText('Permission ceiling')).toBeVisible();
		await page.getByRole('link', { name: 'Format' }).tap();
		await expect(page).toHaveURL(/#format$/);
		await page.getByText('See a rejected workshop payload').tap();
		await expect(page.getByText('Missing required field p.', { exact: false })).toBeVisible();
		await page.getByRole('link', { name: 'N3 in figures' }).tap();
		await expect(page).toHaveURL(/#cost$/);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
		await page.setViewportSize({ width: 320, height: 760 });
		await page.goto('./');
		await expectInstallAboveFold(page);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	});
});

test('trace and deep links work without JavaScript', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'no-preference', baseURL: process.env.N3_PREVIEW_URL ?? 'http://127.0.0.1:4173/' });
	try {
		const page = await context.newPage();
		await page.goto('./');
		await expect(page.locator('#install-command')).toHaveText(installCommand);
		await expect(page.locator('#copy-install')).toBeHidden();
		await expect(page.locator('.hero-art')).toBeVisible();
		await expect(page.locator('.hero-art')).toHaveAttribute('aria-hidden', 'true');
		await expect(page.locator('#hero-motion')).toBeHidden();
		await expect(page.locator('.hero')).not.toHaveAttribute('data-motion');
		await expectSignalStills(page);
		expect(await animationStates(page)).toEqual([]);
		await expectManualInstall(page);
		await expect(page.locator('#graph-note')).toBeVisible();
		await expect(page.locator('.handoff')).toHaveCount(4);
		await page.locator('[data-event="04"]').click();
		await expect(page).toHaveURL(/#event-04$/);
		await expect(page.locator('#event-04 pre')).toContainText('N3 XM');
	} finally {
		await context.close();
	}
});

test('optional graph asset can fail without breaking list selection', async ({ page }) => {
	await page.route('**/assets/graph-*.js', (route) => route.abort());
	await page.goto('./#event-03');
	await expect(page.locator('#graph-note')).toContainText('The network map could not load.');
	await expectSelection(page, '03', 'Gauge → Bench', 'N3 RV');
	await page.locator('[data-event="04"]').click();
	await expectSelection(page, '04', 'Spool → Bench', 'N3 XM');
});

const signals = (page) => page.locator('.ambient-signal');

async function expectSignalStills(page) {
	await expect(signals(page)).toHaveCount(3);
	for (const signal of await signals(page).all()) {
		await expect(signal).toBeInViewport({ ratio: 1 });
		await expect(signal).toHaveCSS('opacity', '0.68');
		await expect(signal).toHaveCSS('animation-name', 'none');
	}
}

const ambient = (page) => page.locator('.hero-art .ambient-prism');
const animationStates = (page) => page.locator('.hero-art')
	.evaluate((artwork) => artwork.getAnimations({ subtree: true }).map(({ playState }) => playState));
const transform = (page) => ambient(page).evaluate((layer) => getComputedStyle(layer).transform);

async function expectFullHeightHero(page) {
	const header = await page.locator('.masthead').boundingBox();
	const hero = await page.locator('.hero').boundingBox();
	const artwork = await page.locator('.hero-art').boundingBox();
	const { width, height } = page.viewportSize();
	expect(header.y).toBe(0);
	expect(hero.y).toBe(header.height);
	expect(hero.y + hero.height).toBeCloseTo(height);
	expect(artwork.x).toBe(0);
	expect(artwork.width).toBe(width);
	expect(Math.abs(height - artwork.y - artwork.height)).toBeLessThan(2);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('NEURALESE N3');
	await expect(page.getByText('Every handoff leaves a trace.')).toBeVisible();
	await expectInstallAboveFold(page);
}

test('ambient artwork fills the viewport and pauses in place by keyboard or offscreen', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 810 });
	await page.goto('./');
	await expectFullHeightHero(page);
	const originalInstall = await page.locator('#install-command').boundingBox();
	const initial = await transform(page);
	await expect.poll(() => transform(page)).not.toBe(initial);
	await saveScreenshot(page, 'ambient-desktop.png');

	const pause = page.getByRole('button', { name: 'Pause background' });
	await pause.focus();
	await page.keyboard.press('Space');
	const play = page.getByRole('button', { name: 'Play background' });
	await expect(play).toBeFocused();
	await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('paused'));
	await ambient(page).evaluate(async (layer) => {
		await Promise.all(layer.getAnimations().map((animation) => animation.ready));
	});
	const paused = await transform(page);
	await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	expect(await transform(page)).toBe(paused);
	expect(await page.locator('#install-command').boundingBox()).toEqual(originalInstall);

	await page.locator('#trace').evaluate((section) => section.scrollIntoView());
	await page.evaluate(() => window.scrollTo(0, 0));
	await expect(play).toBeVisible();
	await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('paused'));
	await play.click();
	await expect.poll(() => transform(page)).not.toBe(paused);

	await page.locator('#trace').evaluate((section) => section.scrollIntoView());
	await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('paused'));
	await page.evaluate(() => window.scrollTo(0, 0));
	await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('running'));
});

test('symbols travel in relay order before the reply crosses back', async ({ page }) => {
	await page.goto('./');
	await expect(page.locator('.hero')).toHaveAttribute('data-motion', 'playing');
	await page.getByRole('button', { name: 'Pause background' }).click();

	const frames = await signals(page).evaluateAll(async (glyphs) => {
		const animations = glyphs.flatMap((glyph) => glyph.getAnimations());
		await Promise.all(animations.map((animation) => animation.ready));

		return [0, 3200, 6000, 9200, 12000, 15200].map((time) => {
			for (const animation of animations) animation.currentTime = time;
			return glyphs.map((glyph) => {
				const { x, y } = glyph.getBoundingClientRect();
				const { opacity } = getComputedStyle(glyph);
				return { x, y, visible: Number(opacity) > .4 };
			});
		});
	});

	const phases = [[frames[0], frames[1]], [frames[2], frames[3]], [frames[4], frames[5]]];
	for (const [index, [early, late]] of phases.entries()) {
		const visible = [0, 1, 2].map((candidate) => candidate === index);
		expect(early.map((glyph) => glyph.visible)).toEqual(visible);
		expect(late.map((glyph) => glyph.visible)).toEqual(visible);
		const dy = late[index].y - early[index].y;
		expect(index === 2 ? -dy : dy).toBeGreaterThan(35);
	}
});

test('reduced motion is static immediately and responds to preference changes', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('./');
	await expect(ambient(page)).toBeVisible();
	await expectSignalStills(page);
	await expect(page.locator('#hero-motion')).toBeHidden();
	expect(await animationStates(page)).toEqual([]);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await expect(page.getByRole('button', { name: 'Pause background' })).toBeVisible();
	await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('running'));
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(page.locator('#hero-motion')).toBeHidden();
	expect(await animationStates(page)).toEqual([]);
});

test.describe('ambient artwork on touch devices', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

	test('fills the mobile viewport with an immediately usable install command', async ({ page }) => {
		await page.goto('./');
		await expectFullHeightHero(page);
		await expect.poll(() => animationStates(page)).toEqual(Array(7).fill('running'));
		await expect(page.getByRole('button', { name: 'Pause background' })).toBeInViewport({ ratio: 1 });
		await saveScreenshot(page, 'ambient-phone.png');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expectSignalStills(page);
		const install = await page.locator('.install').boundingBox();
		for (const signal of await signals(page).all()) {
			expect((await signal.boundingBox()).y).toBeGreaterThan(install.y + install.height);
		}
	});

	test('content extends the hero on a short, narrow viewport', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 300 });
		await page.goto('./');
		const hero = page.locator('.hero');
		const control = page.getByRole('button', { name: 'Pause background' });
		expect((await hero.boundingBox()).height).toBeGreaterThan(300);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
		await page.locator('#install-command').scrollIntoViewIfNeeded();
		await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
		await control.scrollIntoViewIfNeeded();
		await expect(control).toBeInViewport({ ratio: 1 });
	});
});
