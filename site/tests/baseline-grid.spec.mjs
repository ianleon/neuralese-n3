import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

async function geometry(page) {
	await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
	return page.evaluate(() => {
		const root = document.documentElement;
		const guide = getComputedStyle(document.body, '::after');
		return {
			enabled: root.hasAttribute('data-baseline-grid'),
			gradient: guide.backgroundImage,
			pointerEvents: guide.pointerEvents,
			guideTop: parseFloat(guide.top),
			guideHeight: parseFloat(guide.height),
			guideWidth: parseFloat(guide.width),
			pageHeight: root.scrollHeight,
			pageWidth: root.scrollWidth,
			footerBottom: document.querySelector('footer').getBoundingClientRect().bottom + scrollY,
			assets: performance.getEntriesByType('resource').map(({ name }) => name).sort(),
		};
	});
}

function expectFullGuide({ guideTop, guideHeight, guideWidth, pageHeight, pageWidth, footerBottom }) {
	expect(guideTop).toBe(0);
	expect(guideHeight).toBeCloseTo(footerBottom, 0);
	expect(Math.abs(guideHeight - pageHeight)).toBeLessThan(1);
	expect(guideWidth).toBe(pageWidth);
}

async function capture(page, name) {
	if (process.env.N3_SCREENSHOTS) await page.screenshot({ path: resolve(process.env.N3_SCREENSHOTS, name) });
}

for (const { width, height, inset, heroInset, labInset } of [
	{ width: 1440, height: 900, inset: 88, heroInset: 88, labInset: 22 },
	{ width: 390, height: 844, inset: 66, heroInset: 22, labInset: 22 },
]) {
	test.describe(`${width}px viewport`, () => {
		test.use({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390 });

		test('editorial spacing and the opt-in guide stay stable through scrolling and disclosure', async ({ page }) => {
			const graph = page.locator('#graph[data-ready="true"] canvas');
			await page.goto('./');
			await expect(graph).toBeVisible();
			const normal = await geometry(page);
			expect(normal.enabled).toBe(false);
			expect(normal.gradient).toBe('none');
			await capture(page, `editorial-${width}-hero.png`);

			await page.goto('./?grid=0');
			expect((await geometry(page)).gradient).toBe('none');

			await page.goto('./?grid=1');
			await expect(graph).toBeVisible();
			const guided = await geometry(page);
			expect(guided.enabled).toBe(true);
			expect(guided.gradient.replaceAll('rgba(0, 0, 0, 0)', 'transparent')).toMatch(/^repeating-linear-gradient\(rgba\(255, 48, 48, 0\.\d+\) 0px, rgba\(255, 48, 48, 0\.\d+\) 1px, transparent 1px, transparent 22px\)$/);
			expect(guided.pointerEvents).toBe('none');
			expect(guided.pageWidth).toBe(width);
			expect(guided.pageHeight).toBe(normal.pageHeight);
			expect(guided.assets).toEqual(normal.assets);
			expectFullGuide(guided);

			for (const selector of ['.field-notes', '.figures', '.footer']) {
				for (const block of await page.locator(selector).all()) {
					await expect(block).toHaveCSS('padding-top', `${inset}px`);
					await expect(block).toHaveCSS('padding-bottom', `${inset}px`);
				}
			}
			await expect(page.locator('.lab-top')).toHaveCSS('padding-top', `${labInset}px`);
			await expect(page.locator('.hero-content')).toHaveCSS('padding-top', `${heroInset}px`);
			await expect(page.locator('#format p').first()).toHaveCSS('line-height', '22px');

			await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
			await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
			await capture(page, `editorial-${width}-guide.png`);
			await expect(page.getByRole('button', { name: 'Copy command' })).toBeInViewport({ ratio: 1 });
			await page.getByRole('button', { name: 'Copy command' }).click();
			await expect(page.locator('#copy-status')).toHaveText(/Command (copied|selected)\./);

			await page.goto('./?grid=1#trace');
			await expect(graph).toBeVisible();
			const before = await geometry(page);
			const { x, y, width: canvasWidth, height: canvasHeight } = await graph.boundingBox();
			const hit = [x + canvasWidth * (width === 390 ? 0.16 : 0.19), y + canvasHeight * 0.57];
			await expect(async () => {
				if (width === 390) await page.touchscreen.tap(...hit);
				else await page.mouse.click(...hit);
				await expect(page.locator('[data-event="04"]')).toHaveAttribute('aria-current', 'true', { timeout: 300 });
			}).toPass({ timeout: 3000 });
			await capture(page, `editorial-${width}-lab.png`);

			await page.goto('./?grid=1#format');
			await expect(graph).toBeVisible();
			await capture(page, `editorial-${width}-format.png`);
			const method = page.getByText('Read both messages and the counting method', { exact: true });
			await method.click();
			await expect(page.locator('.figures-method')).toHaveAttribute('open', '');
			await capture(page, `editorial-${width}-figures.png`);
			await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
			const after = await geometry(page);
			expect(after.pageHeight).toBeGreaterThan(before.pageHeight);
			expectFullGuide(after);
			await capture(page, `editorial-${width}-footer.png`);
		});
	});
}
