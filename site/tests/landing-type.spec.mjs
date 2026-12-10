import { expect, test } from '@playwright/test';

const installCommand = 'gh skill install ianleon/neuralese-n3 neuralese-n3@v1.0.0 --agent codex';

test.use({ reducedMotion: 'reduce' });

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
	test.describe(`${viewport.width}px landing page`, () => {
		test.use({ viewport });

		test('keeps the project install in view and explains what event 04 shows', async ({ page }) => {
			await page.goto('./');
			const install = page.getByRole('region', { name: 'Install for Codex' });
			await expect(install.getByText(/from your Git project/)).toHaveCount(0);
			const setup = page.getByRole('region', { name: 'Setup details' });
			await expect(setup).toContainText('gh auth login');
			await expect(setup).toContainText('$neuralese-n3');
			const command = install.locator('#install-command');
			await expect(command).toHaveText(installCommand);
			await expect(command).toBeInViewport({ ratio: 1 });
			expect(await command.locator('.command-option').evaluate((option) => option.getClientRects().length)).toBe(1);
			await expect(install.getByRole('button', { name: 'Copy', exact: true })).toBeInViewport({ ratio: 1 });
			await expect(page.locator('#title')).toHaveText('NEURALESE N3');
			await expect(page.locator('.intro-copy')).toHaveText('Structured handoffs for agents, decoded for people.');
			await setup.getByRole('link', { name: 'install command' }).click();
			await expect(page).toHaveURL(/#install$/);
			await expect(command).toBeInViewport({ ratio: 1 });
			await expect(page.locator('main')).not.toContainText('Moth build');
			await expect(page.getByRole('region', { name: 'Why N3?' })).toContainText('the cord rating is missing');
			await page.locator('[data-event="04"]').click();
			await expect(page.locator('.handoff:not([hidden])')).toContainText('request the missing cord rating');
		});

		test('uses one stack and two body weights across prose, controls, code and canvas', async ({ page }) => {
			await page.addInitScript(() => {
				const { fillText } = CanvasRenderingContext2D.prototype;
				const fonts = new Set();
				Object.defineProperty(window, 'graphTextFonts', { value: fonts });
				CanvasRenderingContext2D.prototype.fillText = function (...args) {
					if (this.canvas.closest('#graph')) fonts.add(this.font);
					return fillText.apply(this, args);
				};
			});
			await page.goto('./');
			await expect(page.locator('#graph[data-ready] canvas')).toBeVisible();
			await page.locator('.manual-install summary').click();
			await page.locator('.figures-method summary').click();
			await page.locator('.rejection summary').click();
			const { families, weights, titleWeights } = await page.evaluate(() => {
				const bodyWeights = new Set();
				const stacks = new Set();
				for (const el of document.querySelectorAll('body :not(svg, svg *)')) {
					if (!el.getClientRects().length) continue;
					const { fontFamily, fontWeight } = getComputedStyle(el);
					stacks.add(fontFamily);
					if (!el.closest('#title, .field-notes h2, .figures h2, .figures-number')) {
						bodyWeights.add(fontWeight);
					}
				}
				return {
					families: [...stacks],
					weights: [...bodyWeights].sort(),
					titleWeights: ['#title', '#title span'].map((selector) => +getComputedStyle(document.querySelector(selector)).fontWeight),
				};
			});
			expect(families).toEqual(['system-ui, sans-serif']);
			expect(weights).toEqual(['400', '600']);
			expect(titleWeights[0]).toBeLessThan(titleWeights[1]);
			await expect(page.locator('#title span')).toHaveCSS('color', 'rgb(255, 156, 85)');
			await expect.poll(() => page.evaluate(() => [...window.graphTextFonts])).toEqual(['600 12px system-ui, sans-serif']);
		});
	});
}

test('links use color at rest, keep a visible keyboard outline and underline only on hover', async ({ page }) => {
	await page.goto('./');
	const graphLink = page.getByRole('link', { name: 'Try the graph' });
	for (const link of await page.getByRole('link').all()) {
		await expect(link).toHaveCSS('text-decoration-line', 'none');
		await expect(link).toHaveCSS('color', 'rgb(97, 237, 244)');
	}
	await expect(graphLink).toHaveCSS('box-shadow', 'none');
	await expect(graphLink).toHaveCSS('border-bottom-width', '0px');
	const homeLink = page.locator('.brand');
	await page.keyboard.press('Tab');
	await expect(page.locator('.skip')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(homeLink).toBeFocused();
	await expect(homeLink).toHaveCSS('outline-style', 'solid');
	await expect(homeLink).toHaveCSS('outline-width', '2px');
	await expect(homeLink).toHaveCSS('text-decoration-line', 'none');
	await graphLink.hover();
	await expect(graphLink).toHaveCSS('text-decoration-line', 'underline');
	await page.mouse.move(0, 0);
	await expect(graphLink).toHaveCSS('text-decoration-line', 'none');
});
