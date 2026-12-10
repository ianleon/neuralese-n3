import { expect, test } from '@playwright/test';
import { readInk } from './ink-geometry.mjs';

async function expectFace(page, selector, lineCount) {
	await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
	const geometry = await page.evaluate(readInk, selector);
	expect(geometry.top % 22, selector).toBe(0);
	expect(geometry.height % 22, selector).toBe(0);
	expect(geometry.lines.length, selector).toBeGreaterThanOrEqual(lineCount);
	expect(geometry.lines.every((line, index) => !index || line - geometry.lines[index - 1] === geometry.leading / 22), selector).toBe(true);
	expect(geometry.painted, selector).toBe(true);
	expect(geometry.pointerEvents, selector).toBe('none');
	const [above, below] = geometry.air;
	expect(Math.min(above, below), selector).toBeGreaterThan(5.5);
	expect(Math.abs(above - below), selector).toBeLessThan(3);
	return geometry;
}

async function tail(locator) {
	await locator.scrollIntoViewIfNeeded();
	return locator.evaluate((element) => {
		const { left, width, top, height } = element.getBoundingClientRect();
		const trim = parseFloat(getComputedStyle(element, '::after').bottom);
		const x = left + width / 2;
		const y = top + height - trim / 2;
		return { x, y, hit: element.contains(document.elementFromPoint(x, y)) };
	});
}

for (const viewport of [{ width: 1440, height: 810 }, { width: 390, height: 844 }]) {
	test(`nested faces preserve ink balance and full hit areas at ${viewport.width}px`, async ({ page }) => {
		await page.setViewportSize(viewport);
		await page.goto('./?grid=1');
		await expect(page.locator('#graph[data-ready] canvas')).toBeVisible();
		const command = await expectFace(page, '.command pre', viewport.width === 390 ? 2 : 1);
		expect(command.lines.length).toBe(viewport.width === 390 ? 2 : 1);
		const copy = await expectFace(page, '.copy-button', 1);
		expect(copy.height).toBe(66);
		expect(command.height).toBe(viewport.width === 390 ? 88 : 66);
		for (const face of [command, copy]) {
			expect(Math.min(...face.air)).toBeGreaterThanOrEqual(16);
			expect(Math.min(...face.inlineAir)).toBeGreaterThanOrEqual(21);
		}
		await expect(page.locator('.copy-button')).toBeInViewport({ ratio: 1 });
		if (viewport.width === 1440) expect(copy.lines[0]).toBe(command.lines[0]);
		await expect(page.locator('.command pre')).toBeInViewport({ ratio: 1 });

		const button = page.locator('.motion-toggle');
		await expect(button).toHaveText('Pause background');
		expect((await expectFace(page, '.motion-toggle', 1)).height).toBe(44);
		const hit = await tail(button);
		expect(hit.hit).toBe(true);
		await page.mouse.click(hit.x, hit.y);
		await expect(button).toHaveText('Play background');
		expect((await expectFace(page, '.motion-toggle', 1)).height).toBe(44);
		await button.focus();
		await page.keyboard.press('Space');
		await expect(button).toHaveText('Pause background');
		await expect(button).toBeFocused();

		const event = page.locator('[data-event="04"]');
		const eventHit = await tail(event);
		expect(eventHit.hit).toBe(true);
		await page.mouse.click(eventHit.x, eventHit.y);
		await expect(event).toHaveAttribute('aria-current', 'true');
		await expect(page.locator('#event-04')).toBeFocused();
		// Focusing the inspector can scroll the row out from under the pointer.
		await event.hover();
		await expect(event).toHaveCSS('text-decoration-line', 'underline');
		await page.mouse.move(0, 0);
		await expect(event).toHaveCSS('text-decoration-line', 'none');
		await expectFace(page, '[data-event="04"]', 1);
		await expectFace(page, '#event-04 .wire-label', 1);
		await expectFace(page, '#event-04 pre', 7);
		await page.locator('[data-agent="spool"]').click();
		await expect(page.locator('[data-agent="spool"]')).toHaveAttribute('aria-current', 'true');
		await expectFace(page, '[data-agent="spool"]', 1);

		const disclosure = page.locator('.figures-method summary');
		await disclosure.click();
		await expectFace(page, '.figures-examples pre', 7);
		await disclosure.click();
		await expect(page.locator('.figures-examples pre').first()).toBeHidden();

		if (viewport.width === 390) {
			await page.setViewportSize({ width: 320, height: 760 });
			await expect.poll(async () => (await page.locator('.command pre').boundingBox()).height).toBe(110);
			const narrow = await expectFace(page, '.command pre', 3);
			expect(Math.min(...narrow.inlineAir)).toBeGreaterThanOrEqual(21);
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

			await page.setViewportSize(viewport);
			await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
			await expect(page.locator('.copy-button')).toHaveCSS('font-size', '24px');
			await expect.poll(async () => (await page.locator('.copy-button').boundingBox()).height).toBe(88);
			for (const [selector, lines] of [['.copy-button', 1], ['.command pre', 2], ['.motion-toggle', 1]]) {
				const enlarged = await expectFace(page, selector, lines);
				expect(enlarged.face[0]).toBeGreaterThan(0);
				expect(enlarged.face[1]).toBe(0);
			}
		}
	});
}
