import { expect, test } from '@playwright/test';

function visibleHeroText(hero) {
	const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT);
	const text = [];
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const label = node.textContent.trim();
		const element = node.parentElement;
		if (!label || element.closest('svg, canvas, .sr-only, details:not([open]) > :not(summary)')) continue;
		const range = document.createRange();
		range.selectNodeContents(node);
		const { fontSize, visibility } = getComputedStyle(element);
		if (visibility !== 'visible' || ![...range.getClientRects()].some(({ width, height }) => width && height)) continue;
		text.push({ label, size: parseFloat(fontSize) });
	}
	return text;
}

function expectTextFloor(text, minimum) {
	expect(text.filter(({ size }) => size < minimum)).toEqual([]);
	expect(Math.min(...text.map(({ size }) => size))).toBe(minimum);
}

const viewports = [{ width: 1440, height: 810 }, { width: 390, height: 844 }];

for (const viewport of viewports) {
	test.describe(`hero text at ${viewport.width} × ${viewport.height}`, () => {
		test.use({ viewport });

		test('keeps all visible hero text at 1rem or larger and the command above the fold', async ({ page }) => {
			await page.goto('./');
			await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
			const hero = page.locator('.hero');
			const command = hero.locator('#install-command');
			const copy = hero.getByRole('button', { name: 'Copy', exact: true });
			await expect(command).toBeInViewport({ ratio: 1 });
			await expect(copy).toBeInViewport({ ratio: 1 });

			const pause = hero.getByRole('button', { name: 'Pause background' });
			await expect(pause).toBeVisible();
			const closed = await hero.evaluate(visibleHeroText);
			expect(closed.map(({ label }) => label)).toContain('Pause background');
			expect(closed.map(({ label }) => label)).not.toContain('Download the skill ZIP');
			expectTextFloor(closed, 16);
			await copy.click();
			await expect(hero.locator('#copy-status')).toHaveText(/Command (copied|selected)\./);
			expectTextFloor(await hero.evaluate(visibleHeroText), 16);

			const setup = page.getByRole('region', { name: 'Setup details' });
			await setup.locator('.manual-install summary').click();
			await expect(setup.getByRole('link', { name: 'Download the skill ZIP' })).toBeVisible();
			const open = await hero.evaluate(visibleHeroText);
			expect(open.map(({ label }) => label)).not.toContain('Download the skill ZIP');
			expectTextFloor(open, 16);

			await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
			await expect(hero.locator('#install-heading')).toHaveCSS('font-size', '24px');
			expectTextFloor(await hero.evaluate(visibleHeroText), 24);
		});
	});
}
