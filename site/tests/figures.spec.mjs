import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const figures = (page) => page.getByRole('region', { name: 'What a handoff carries.' });
const method = (page) => figures(page).locator('summary');
const comparison = (page) => figures(page).getByRole('heading', { name: /135 vs 147 UTF-8 bytes/ });

test('figures text arrives once and remains unchanged on return', async ({ page }) => {
	await page.addInitScript(() => {
		window.figureAnimations = [];
		document.addEventListener('animationstart', ({ target, animationName }) => {
			if (animationName === 'figures-arrive') window.figureAnimations.push(target.textContent);
		});
	});
	await page.goto('./');
	const headline = figures(page).getByRole('heading', { name: 'What a handoff carries.' });
	await expect(headline).not.toHaveClass('figures-arrived');
	await expect(comparison(page)).toHaveText(/135 vs 147 UTF-8 bytes in one fictional handoff/);
	await headline.scrollIntoViewIfNeeded();
	await comparison(page).scrollIntoViewIfNeeded();
	await expect.poll(() => page.evaluate(() => window.figureAnimations.length)).toBe(5);

	await page.locator('h1').scrollIntoViewIfNeeded();
	await comparison(page).scrollIntoViewIfNeeded();
	await expect.poll(() => comparison(page).evaluate((element) => element.getAnimations().length)).toBe(0);
	expect(await page.evaluate(() => window.figureAnimations.length)).toBe(5);
	await expect(figures(page).locator('[aria-live], [role="status"]')).toHaveCount(0);
});

test.describe('reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('figures and exact examples are available by keyboard with no text animation', async ({ page }) => {
		await page.goto('./');
		const link = page.getByRole('link', { name: 'N3 in figures' });
		await link.focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/#cost$/);
		await expect(comparison(page)).toBeInViewport();
		await expect(comparison(page)).toHaveCSS('animation-name', 'none');
		await expect(comparison(page)).toHaveCSS('opacity', '1');

		await method(page).focus();
		await page.keyboard.press('Enter');
		await expect(method(page)).toBeFocused();
		await expect(figures(page).getByText('N3 · 135 bytes')).toBeVisible();
		await expect(figures(page).getByText('Agent English · 147 bytes')).toBeVisible();
		const payloads = await figures(page).locator('pre code').allTextContents();
		expect(payloads.map((payload) => Buffer.byteLength(payload, 'utf8'))).toEqual([135, 147]);
		await expect(figures(page).getByText(/Bytes do not predict token savings.*model you use, including any retries/)).toBeVisible();

		if (process.env.N3_FIGURES_SCREENSHOT) {
			await method(page).blur();
			await figures(page).screenshot({ path: resolve(process.env.N3_FIGURES_SCREENSHOT) });
		}
	});
});

test.describe('small viewport with JavaScript disabled', () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 760 }, isMobile: true });

	test('shows final figures and the disclosure fits when expanded', async ({ page }) => {
		await page.goto('./#cost');
		await expect(figures(page).getByRole('heading', { name: '5 Required fields' })).toBeVisible();
		await expect(figures(page).getByRole('heading', { name: '4 Route types' })).toBeVisible();
		await expect(comparison(page)).toBeVisible();
		await expect(comparison(page)).toHaveCSS('opacity', '1');
		await method(page).click();
		await expect(figures(page).locator('pre code')).toHaveCount(2);
		for (const payload of await figures(page).locator('pre code').all()) await expect(payload).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
	});
});
