import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

async function measureLockup(page) {
	return page.locator('.brand-name').evaluate((wordmark) => {
		const probe = document.createElement('span');
		probe.className = 'baseline-probe';
		wordmark.prepend(probe);
		const baseline = probe.getBoundingClientRect().top;
		probe.remove();

		const style = getComputedStyle(wordmark);
		const context = document.createElement('canvas').getContext('2d');
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		const ink = context.measureText(wordmark.textContent.trim());
		const inkCenter = baseline + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;

		const image = wordmark.closest('.brand').querySelector('img');
		const box = image.getBoundingClientRect();
		const imageStyle = getComputedStyle(image);
		const topInset = parseFloat(imageStyle.paddingTop);
		const leftInset = parseFloat(imageStyle.paddingLeft);
		// The SVG square fills its viewBox. Contain fits it inside the content box.
		const size = Math.min(
			box.width - leftInset - parseFloat(imageStyle.paddingRight),
			box.height - topInset - parseFloat(imageStyle.paddingBottom),
		);
		const iconCenter = box.top + topInset + size / 2;
		return {
			baseline, inkCenter, iconCenter, difference: iconCenter - inkCenter, size,
			mastheadHeight: wordmark.closest('.masthead').getBoundingClientRect().height,
			gap: wordmark.getBoundingClientRect().left - box.left - leftInset - size,
			audited: image.hasAttribute('data-box'),
		};
	});
}

for (const [width, height] of [[1440, 810], [1306, 1310], [390, 844], [320, 760]]) {
	test(`masthead painted centers at ${width} × ${height}`, async ({ page }, info) => {
		await page.setViewportSize({ width, height });
		await page.goto('./?grid=1');
		for (const scale of [100, 150, 200]) {
			if (scale > 100) {
				await page.evaluate(async (size) => {
					document.documentElement.style.fontSize = `${size}%`;
					// Let the resize observer invalidate the previous rhythm before waiting.
					await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				}, scale);
			}
			await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
			await expect.poll(async () => {
				const sample = await measureLockup(page);
				return Math.abs(sample.difference);
			}).toBeLessThanOrEqual(1.5);
			const sample = await measureLockup(page);
			console.log(JSON.stringify({ width, scale, ...sample }));
			expect(sample.size).toBeCloseTo(33);
			expect(sample.gap).toBeCloseTo(width <= 470 ? 15 : 18);
			expect(sample.baseline).toBe(width <= 770 ? 30 : 60);
			expect(sample.audited).toBe(false);
			if (scale === 100) {
				expect(sample.mastheadHeight).toBe(width <= 770 ? 60 : 90);
				await page.locator('.masthead').screenshot({ path: info.outputPath('masthead.png') });
				await page.evaluate(() => { delete document.documentElement.dataset.baselineGrid; });
				await page.locator('.masthead').screenshot({ path: info.outputPath('masthead-no-grid.png') });
				await page.evaluate(() => { document.documentElement.dataset.baselineGrid = ''; });
			}
		}
	});
}
