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
	const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce', baseURL: process.env.N3_PREVIEW_URL ?? 'http://127.0.0.1:4173/' });
	try {
		const page = await context.newPage();
		await page.goto('./');
		await expect(page.locator('#install-command')).toHaveText(installCommand);
		await expect(page.locator('#copy-install')).toBeHidden();
		await expectSettledNote(page.getByRole('img', { name: 'A folded N3 field note from Bench to Fold' }));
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

test('field note travels folded, opens at Fold, and settles into the route map', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 768 });
	await page.goto('./');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('NEURALESE N3');
	await expect(page.getByText('Every handoff leaves a trace.')).toBeVisible();
	await expectInstallAboveFold(page);
	const install = page.locator('#install-command');
	const installBefore = await install.boundingBox();
	const note = page.getByRole('img', { name: 'A folded N3 field note from Bench to Fold' });

	const seek = (time) => note.evaluate((svg, time) => {
		const animations = svg.getAnimations({ subtree: true });
		for (const animation of animations) {
			animation.pause();
			animation.currentTime = time;
		}
		const style = (selector) => getComputedStyle(svg.querySelector(selector));
		const matrix = new DOMMatrixReadOnly(style('.note-carriage').transform);
		return {
			count: animations.length,
			x: matrix.m41,
			packet: Number(style('.note-packet').opacity),
			open: Number(style('.note-open').opacity),
			hinge: style('.note-right').transform,
			network: Number(style('.note-network').opacity),
		};
	}, time);

	const departure = await seek(0);
	const flight = await seek(1550);
	expect(flight.count).toBe(7);
	expect(flight.x).toBeGreaterThan(departure.x + 200);
	expect(flight).toMatchObject({ packet: 1, open: 0, network: 0 });
	await saveScreenshot(page, 'folded-flight.png');

	const unfolding = await seek(2690);
	expect(unfolding).toMatchObject({ packet: 0, open: 1, network: 0 });
	expect(unfolding.hinge).not.toBe('none');
	await saveScreenshot(page, 'unfolding.png');

	await seek(4220);
	await note.evaluate(async (svg) => {
		const animations = svg.getAnimations({ subtree: true });
		for (const animation of animations) animation.play();
		await Promise.all(animations.map((animation) => animation.finished));
	});
	expect(await note.evaluate((svg) => svg.getAnimations({ subtree: true }).map(({ playState }) => playState)))
		.toEqual(Array(7).fill('finished'));
	await expectSettledNote(note);
	for (const value of ['draft', 'pattern@2', 'may mark the paper copy only', 'Fold']) {
		await expect(page.locator('#event-01 pre')).toContainText(value);
	}
	expect(await install.boundingBox()).toEqual(installBefore);
	await saveScreenshot(page, 'settled-desktop.png');
});

async function expectSettledNote(note) {
	await expect(note.locator('.note-open')).toHaveCSS('opacity', '1');
	await expect(note.locator('.note-packet')).toHaveCSS('opacity', '0');
	await expect(note.locator('.note-network')).toHaveCSS('opacity', '1');
	await expect(note.locator('.note-right')).toHaveCSS('transform', 'none');
}

test('reduced motion and a small screen both use the settled artwork', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('./');
	const note = page.getByRole('img', { name: 'A folded N3 field note from Bench to Fold' });
	await expectSettledNote(note);
	expect(await note.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
	await expectInstallAboveFold(page);

	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.reload();
	await expectSettledNote(note);
	expect(await note.evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
	await expectInstallAboveFold(page);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await saveScreenshot(page, 'settled-mobile.png');
});
