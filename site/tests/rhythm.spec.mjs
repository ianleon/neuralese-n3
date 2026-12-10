import { expect, test } from '@playwright/test';

const motivation = (page) => page.getByRole('region', { name: 'Why N3?' });

async function readRhythm(page) {
	return motivation(page).evaluate((section) => {
		function measure(element) {
			const probe = document.createElement('span');
			probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
			element.prepend(probe);
			const baseline = probe.getBoundingClientRect().top;
			probe.remove();
			const { top, right, bottom, left } = element.getBoundingClientRect();
			return { baseline, top, right, bottom, left, line: parseFloat(getComputedStyle(element).lineHeight) };
		}

		const unit = parseFloat(getComputedStyle(document.documentElement).fontSize) / 4;
		const label = measure(section.querySelector('.section-tag'));
		const heading = measure(section.querySelector('h2'));
		const paragraphs = Array.from(section.querySelectorAll('p'), measure);
		const link = measure(section.querySelector('a'));
		const heroEnd = document.querySelector('.hero').getBoundingClientRect().bottom;
		const graphStart = document.querySelector('#trace').getBoundingClientRect().top;
		return { unit, label, heading, paragraphs, link, heroEnd, graphStart };
	});
}

function expectOnGrid(distance, unit) {
	expect(Math.abs(distance - Math.round(distance / unit) * unit)).toBeLessThan(0.1);
}

function expectParagraphRhythm({ unit, paragraphs }) {
	const proseStep = 5.5 * unit;
	for (const [index, paragraph] of paragraphs.entries()) {
		const previous = paragraphs[index - 1];
		expect(paragraph.line).toBeCloseTo(proseStep);
		expectOnGrid(paragraph.bottom - paragraph.top, proseStep);
		if (previous) {
			expect(paragraph.top - previous.bottom).toBeCloseTo(proseStep);
			expectOnGrid(paragraph.baseline - previous.baseline, proseStep);
		}
	}
}

test.use({ reducedMotion: 'reduce' });

test('editorial typography shares a desktop baseline and separates the graph', async ({ page }) => {
	await page.goto('./');
	const rhythm = await readRhythm(page);
	const { unit, label, heading, paragraphs, link, heroEnd, graphStart } = rhythm;
	expect(label.right).toBeLessThan(heading.left);
	expect(label.baseline).toBeCloseTo(heading.baseline);
	expect(heading.top - heroEnd).toBeCloseTo(22 * unit);
	expect(graphStart - link.bottom).toBeCloseTo(22 * unit);
	expect(link.left).toBeCloseTo(heading.left);
	expect(paragraphs[0].left).toBeCloseTo(heading.left);
	expectParagraphRhythm(rhythm);
	for (const element of [label, heading, link]) expectOnGrid(element.line, unit);

	for (const selector of ['#format h2', '#format h3', '#cost h2', '#cost summary', '.footer', '#trace pre']) {
		const line = await page.locator(selector).first().evaluate((element) => parseFloat(getComputedStyle(element).lineHeight));
		expectOnGrid(line, unit);
	}
});

test('the stacked editorial layout keeps its track at mobile width and larger text', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('./');

	for (const fontSize of ['100%', '150%']) {
		await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, fontSize);
		const rhythm = await readRhythm(page);
		const { unit, label, heading, paragraphs, link, heroEnd, graphStart } = rhythm;
		expect(heading.top - label.bottom).toBeCloseTo(2 * unit);
		expect(label.top - heroEnd).toBeCloseTo(13.75 * unit);
		expect(graphStart - link.bottom).toBeCloseTo(13.75 * unit);
		expectParagraphRhythm(rhythm);
		for (const element of [label, heading, link]) expectOnGrid(element.line, unit);
		for (const element of [heading, ...paragraphs, link]) {
			expect(element.left).toBeCloseTo(label.left);
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	}
});
