import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const viewports = [
	{ width: 1440, height: 810 },
	{ width: 1306, height: 1310 },
	{ width: 390, height: 844 },
	{ width: 320, height: 760 },
];

test.use({ reducedMotion: 'reduce' });

async function readRhythm(page) {
	return page.evaluate(() => {
		const label = (element) => element.id || element.textContent.trim().slice(0, 44);
		const visible = (element) => element.getBoundingClientRect().height > 0;
		const phaseError = (y) => Math.abs(y - 22 * Math.round(y / 22));
		const probe = () => {
			const marker = document.createElement('span');
			marker.style.cssText = 'display:inline-block;vertical-align:baseline;width:0;height:0;padding:0;border:0';
			return marker;
		};

		// A Range reports font bounds rather than a baseline. Calibrate its
		// top against a separate marker once per font, then read every rendered
		// text fragment without inserting anything into the measured prose.
		const sample = document.createElement('span');
		sample.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;white-space:nowrap;line-height:88px';
		const text = document.createTextNode('Ag');
		const marker = probe();
		sample.append(marker, text);
		document.body.append(sample);
		const range = document.createRange();
		const fonts = new Map();
		function fontOffset(element) {
			const style = getComputedStyle(element);
			const properties = ['fontFamily', 'fontSize', 'fontStyle', 'fontWeight', 'fontStretch', 'fontVariantCaps'];
			const values = properties.map((property) => style[property]);
			const key = values.join('|');
			if (!fonts.has(key)) {
				for (const [index, property] of properties.entries()) sample.style[property] = values[index];
				const fontRange = document.createRange();
				fontRange.selectNodeContents(text);
				fonts.set(key, marker.getBoundingClientRect().top - fontRange.getBoundingClientRect().top);
			}
			return fonts.get(key);
		}

		function textLines(element) {
			const bounds = element.getBoundingClientRect();
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			const lines = [];
			for (let node; (node = walker.nextNode());) {
				if (!node.data.trim()) continue;
				const offset = fontOffset(node.parentElement);
				range.selectNodeContents(node);
				for (const rect of range.getClientRects()) {
					if (!rect.width) continue;
					lines.push({ y: rect.top + offset + scrollY, overflow: Math.max(0, bounds.top - rect.top, rect.bottom - bounds.bottom) });
				}
			}
			return lines;
		}

		const groups = [...document.querySelectorAll('[data-rhythm]')];
		const anchors = [...document.querySelectorAll('[data-line]'), ...groups.filter((box) => !box.querySelector('[data-line]'))].filter(visible);
		const baselines = anchors.map((element) => {
			const lines = textLines(element);
			const first = probe();
			element.prepend(first);
			const y = first.getBoundingClientRect().top + scrollY;
			first.remove();
			return { name: label(element), y, lineHeight: parseFloat(getComputedStyle(element).lineHeight), lines };
		});
		const rows = [...groups, ...document.querySelectorAll('[data-box], [data-line]')]
			.filter((box) => visible(box) && (!box.matches('[data-line]') || getComputedStyle(box.parentElement).display === 'contents'))
			.map((box) => {
				const { top, height } = box.getBoundingClientRect();
				return { name: label(box), top: top + scrollY, height };
			});
		sample.remove();

		const firstY = new Map(anchors.map((anchor, index) => [anchor, baselines[index].y]));
		const shared = groups.filter((group) => getComputedStyle(group).display !== 'contents')
			.map((group) => [...group.querySelectorAll('[data-line]')]);
		for (const selector of ['.brand-name, nav a', '.manual-install summary > [data-line], .source-link', '.footer > *', '.command pre, .copy-button > span', '.figures-number', '.figures-stat h3 > span:last-child', '.figures-stat > p', '.figures-examples dt']) {
			const peers = [...document.querySelectorAll(selector)].filter((element) => firstY.has(element));
			const top = Math.min(...peers.map((element) => (element.closest('summary') ?? element).getBoundingClientRect().top));
			shared.push(peers.filter((element) => Math.abs((element.closest('summary') ?? element).getBoundingClientRect().top - top) < 1));
		}
		const peerDifferences = shared.filter((peers) => peers.length > 1 && peers.every((peer) => firstY.has(peer)))
			.map((peers) => {
				const positions = peers.map((peer) => firstY.get(peer));
				return { name: peers.map(label).join(' / '), error: Math.max(...positions) - Math.min(...positions) };
			});

		const drift = (values) => Math.max(0, ...values.map(phaseError));
		const fragments = baselines.flatMap(({ name, lines }) => lines.map((line) => ({ name, ...line })));
		return {
			maxBaselineError: drift([...baselines, ...fragments].map(({ y }) => y)),
			maxStartError: drift(rows.map(({ top }) => top)),
			maxHeightError: drift(rows.map(({ height }) => height)),
			maxPeerError: Math.max(0, ...peerDifferences.map(({ error }) => error)),
			errors: [
				...baselines.filter(({ y, lineHeight }) => phaseError(y) > 1 || phaseError(lineHeight) > 0.01),
				...fragments.filter(({ y, overflow }) => phaseError(y) > 1 || overflow > 1),
				...rows.filter(({ top, height }) => phaseError(top) > 1 || phaseError(height) > 1),
				...peerDifferences.filter(({ error }) => error > 1),
			],
			baselines: baselines.length,
			fragments: fragments.length,
			rows: rows.length,
			examples: [...baselines.filter(({ name }) => ['title', 'install-heading', 'trace-heading', 'inspector-heading', 'cost-heading'].includes(name)), ...rows.filter(({ name }) => ['install', 'trace', 'graph', 'cost'].includes(name))],
			width: document.documentElement.scrollWidth,
		};
	});
}

async function verifyRhythm(page, state) {
	await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
	let result;
	await expect(async () => {
		result = await readRhythm(page);
		expect(result.errors, state).toEqual([]);
		expect(result, state).toMatchObject({
			maxBaselineError: 0, maxStartError: 0, maxHeightError: 0, maxPeerError: 0,
		});
	}).toPass({ timeout: 2500 });
	expect(result.width).toBe(page.viewportSize().width);
	expect(result.baselines).toBeGreaterThan(65);
	expect(result.fragments).toBeGreaterThan(result.baselines + 25);
	expect(result.rows).toBeGreaterThan(75);
	console.log(JSON.stringify({ state, ...result }));
	return result;
}

async function disclosureGeometry(summary) {
	return summary.evaluate((element) => {
		const label = element.querySelector('[data-line]');
		const box = element.getBoundingClientRect();
		const text = label.getBoundingClientRect();
		const style = getComputedStyle(element);
		const marker = getComputedStyle(element, '::before');
		const markerTrack = parseFloat(style.gridTemplateColumns);
		const markerRight = box.left + markerTrack;
		const markerCenter = box.top + parseFloat(style.paddingTop)
			+ parseFloat(marker.marginTop) + parseFloat(marker.height) / 2;
		return {
			gap: text.left - markerRight,
			slot: text.left - box.left,
			center: markerCenter - text.top,
			height: box.height,
			label: [text.left - box.left, text.top - box.top, text.height],
			direction: marker.clipPath,
		};
	});
}

async function openDisclosure(page, selector, keyboard = false) {
	const summary = page.locator(selector);
	const before = await disclosureGeometry(summary);
	expect(before).toMatchObject({
		gap: 11, slot: 22, center: 11, direction: 'polygon(0px 0px, 100% 50%, 0px 100%)',
	});
	expect(before.height % 22).toBe(0);
	if (keyboard) {
		await summary.focus();
		await summary.press('Space');
	} else {
		await summary.click();
	}
	await expect(summary.locator('..')).toHaveAttribute('open', '');
	await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
	await expect.poll(() => disclosureGeometry(summary)).toEqual({
		...before, direction: 'polygon(0px 0px, 100% 0px, 50% 100%)',
	});
}

for (const viewport of viewports) {
	test(`measured tracks at ${viewport.width} × ${viewport.height}`, async ({ page }) => {
		await page.setViewportSize(viewport);
		await page.goto('./');
		await expect(page.locator('#graph[data-ready] canvas')).toBeVisible();
		await expect(page.locator('html')).toHaveAttribute('data-rhythm-ready', '');
		await expect(page.locator('#install-command')).toBeInViewport({ ratio: 1 });
		const normal = await verifyRhythm(page, 'default');
		await page.goto('./?grid=1');
		await expect(page.locator('#graph[data-ready] canvas')).toBeVisible();
		expect(await verifyRhythm(page, 'guide')).toEqual(normal);
		if (process.env.N3_SCREENSHOTS) {
			await page.screenshot({ path: resolve(process.env.N3_SCREENSHOTS, `tracks-${viewport.width}-hero.png`) });
		}
		if (viewport.width === 1440 || viewport.width === 390) {
			await page.emulateMedia({ reducedMotion: 'no-preference' });
			await expect(page.locator('.hero')).toHaveAttribute('data-scene', 'webgl');
			await expect(page.getByRole('button', { name: 'Pause background' })).toBeInViewport({ ratio: 1 });
			await verifyRhythm(page, 'WebGL with motion control');
			await page.emulateMedia({ reducedMotion: 'reduce' });
		}

		// Native disclosure and selection must change content without changing phase.
		await openDisclosure(page, '.manual-install summary', true);
		await page.locator('[data-event="04"]').click();
		await expect(page.locator('[data-event="04"]')).toHaveAttribute('aria-current', 'true');
		await openDisclosure(page, '.rejection summary');
		await openDisclosure(page, '.figures-method summary');
		const open = await verifyRhythm(page, 'expanded and event 04');
		expect(open.rows).toBeGreaterThan(normal.rows);
		if (process.env.N3_SCREENSHOTS) {
			for (const [section, selector] of [['lab', '#trace'], ['figures', '#cost'], ['footer', 'footer']]) {
				await page.locator(selector).evaluate((element) => element.scrollIntoView());
				await page.screenshot({ path: resolve(process.env.N3_SCREENSHOTS, `tracks-${viewport.width}-${section}.png`) });
			}
		}

		if (viewport.width === 320) {
			await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
			await verifyRhythm(page, 'expanded at 150% text');
			const wrapped = await disclosureGeometry(page.locator('.figures-method summary'));
			expect(wrapped.label[2]).toBeGreaterThan(22);
			expect(wrapped).toMatchObject({ gap: 11, slot: 22, center: 11 });
		}
	});
}
