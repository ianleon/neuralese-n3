export function openDetails(elements, selector) {
	if (!elements.length || elements.some(el => !(el instanceof HTMLDetailsElement))) {
		throw new Error(`openDetails selector must match only <details>: ${selector}`);
	}
	elements.forEach(element => { element.open = true; });
}

export async function waitForFonts() {
	await document.fonts.ready;
	await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	return document.fonts.status === 'loaded';
}

// Runs in the browser. Keep dependencies inside this function for Playwright serialization.
export function measurePage({ text = {}, boxes = {}, dividers = {}, peers = {} }) {
	const epsilon = 1 / 64; // Blink layout unit, independent of the design tolerance.
	const rectValues = ({ x, y, width, height }) => [x, y, width, height];
	const unchanged = (a, b) => a.length === b.length &&
		a.every((value, i) => Math.abs(value - b[i]) <= epsilon);
	const unsupported = (reason) => { throw new Error(reason); };
	class ProbeError extends Error {}

	function checkBox(element) {
		if (!(element instanceof HTMLElement)) unsupported('requires an HTML element');
		for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
			const css = getComputedStyle(ancestor);
			if (css.writingMode !== 'horizontal-tb' || css.zoom !== '1' ||
				[css.transform, css.translate, css.rotate, css.scale, css.perspective].some(value => value !== 'none')) {
				unsupported('vertical writing, CSS zoom, transforms, and perspective are unsupported');
			}
			if (['fixed', 'sticky'].includes(css.position) || css.contentVisibility !== 'visible' ||
				css.columnCount !== 'auto' || css.columnWidth !== 'auto') {
				unsupported('fixed/sticky, content-visibility, and multicolumn layout are unsupported');
			}
		}
		const rects = element.getClientRects();
		if (rects.length !== 1 || getComputedStyle(element).visibility !== 'visible') {
			unsupported('requires one visible, unfragmented box');
		}
		return rects[0];
	}

	function checkTextFlow(element) {
		if (element.isContentEditable || !['block', 'flow-root', 'inline-block', 'list-item', 'inline'].includes(getComputedStyle(element).display)) {
			unsupported('text target must be a noneditable element containing inline text');
		}
		for (const inline of [element, ...element.querySelectorAll('*')]) {
			const css = getComputedStyle(inline);
			if (inline !== element && (!(inline instanceof HTMLElement) ||
				!['inline', 'none'].includes(css.display) || css.verticalAlign !== 'baseline' ||
				css.position !== 'static' || css.cssFloat !== 'none' ||
				['IMG', 'INPUT', 'SELECT', 'TEXTAREA', 'WBR', 'IFRAME', 'OBJECT', 'VIDEO', 'AUDIO', 'CANVAS'].includes(inline.tagName))) {
				unsupported('only normal baseline-aligned inline descendants and <br> are supported');
			}
			if (['::before', '::after'].some(pseudo =>
				!['normal', 'none'].includes(getComputedStyle(inline, pseudo).content))) {
				unsupported('generated inline content is unsupported');
			}
		}
	}

	const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
	const range = document.createRange();
	function glyphRect(node, start, end) {
		range.setStart(node, start);
		range.setEnd(node, end);
		const rects = Array.from(range.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0);
		if (rects.length > 1) unsupported('a grapheme has multiple rendered rectangles');
		return rects[0] && rectValues(rects[0]);
	}

	function textRuns(element) {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		const runs = [];
		while (walker.nextNode()) {
			const node = walker.currentNode;
			if (getComputedStyle(node.parentElement).visibility !== 'visible') continue;
			const glyphs = [];
			const anchors = new Map();
			for (const { segment, index } of graphemes.segment(node.data)) {
				if (/^\s+$/u.test(segment)) continue;
				const end = index + segment.length;
				const rect = glyphRect(node, index, end);
				if (!rect) continue;
				const glyph = { start: index, end, rect };
				glyphs.push(glyph);
				const lineKey = `${rect[1]}:${rect[3]}`;
				if (!anchors.has(lineKey)) anchors.set(lineKey, []);
				anchors.get(lineKey).push(glyph);
			}
			if (glyphs.length) runs.push({ node, glyphs, anchors: [...anchors.values()] });
		}
		if (!runs.length) unsupported('no visible text glyphs');
		return runs;
	}

	function insertProbes({ node, anchors }, restore) {
		const pieces = [{ start: 0, node }];
		for (const anchor of [...anchors].sort((a, b) => b.offset - a.offset)) {
			const probe = document.createElement('span');
			probe.setAttribute('aria-hidden', 'true');
			probe.style.cssText = 'all:initial!important;display:inline-block!important;' +
				'width:0!important;height:0!important;overflow:hidden!important;' +
				'vertical-align:baseline!important;line-height:0!important;font-size:0!important;' +
				'pointer-events:none!important;visibility:hidden!important';
			if (anchor.offset === 0 || anchor.offset === node.length) {
				if (anchor.offset === 0) node.before(probe);
				else node.after(probe);
				restore.push(() => probe.remove());
			} else {
				const tail = node.splitText(anchor.offset);
				node.after(probe);
				pieces.push({ start: anchor.offset, node: tail });
				restore.push(() => {
					node.appendData(tail.data);
					tail.remove();
					probe.remove();
				});
			}
			anchor.probe = probe;
		}
		return pieces.sort((a, b) => b.start - a.start);
	}

	function measureBaselines(element) {
		checkBox(element);
		checkTextFlow(element);
		const runs = textRuns(element);
		const placements = [
			glyphs => after(glyphs.at(-1)),
			(glyphs, node) => wordBoundary(glyphs, node, -1),
			(glyphs, node) => wordBoundary(glyphs, node, 0),
			glyphs => ({ ...glyphs[0], offset: glyphs[0].start }),
		];
		for (const place of placements.slice(0, -1)) {
			try {
				return probeBaselines(element, runs, place);
			} catch (error) {
				if (!(error instanceof ProbeError)) throw error;
			}
		}
		return probeBaselines(element, runs, placements.at(-1));
	}

	const after = glyph => ({ ...glyph, offset: glyph.end });

	function wordBoundary(glyphs, node, index) {
		const boundaries = glyphs.slice(0, -1).filter(glyph => /\s/u.test(node.data[glyph.end]));
		return after(boundaries.at(index) ?? glyphs.at(-1));
	}

	function probeBaselines(element, runs, place) {
		const frame = [];
		for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
			frame.push([ancestor, rectValues(ancestor.getBoundingClientRect())]);
		}
		const restore = [];
		try {
			const probes = runs.map(({ node, anchors }) => ({ node, anchors: anchors.map(glyphs => place(glyphs, node)) }));
			const segments = probes.map(run => insertProbes(run, restore));
			if (frame.some(([ancestor, rect]) => !unchanged(rect, rectValues(ancestor.getBoundingClientRect())))) {
				throw new ProbeError('baseline probes changed box geometry');
			}
			const baselines = [];
			for (const [i, run] of runs.entries()) {
				for (const { start, end, rect } of run.glyphs) {
					const piece = segments[i].find(piece => piece.start <= start);
					const actual = glyphRect(piece.node, start - piece.start, end - piece.start);
					if (!actual || !unchanged(rect, actual)) throw new ProbeError('baseline probes changed text geometry');
				}
				for (const { rect: [left, top, glyphWidth, height], probe } of probes[i].anchors) {
					const { x, y, width, height: probeHeight } = probe.getBoundingClientRect();
					if (width !== 0 || probeHeight !== 0 || y < top || y > top + height ||
						x < left - epsilon || x > left + glyphWidth + epsilon) {
						throw new ProbeError('could not place a zero-area baseline probe on its text line');
					}
					baselines.push(y + window.scrollY);
				}
			}
			return baselines.sort((a, b) => a - b).filter((y, i, all) =>
				i === 0 || y - all[i - 1] > epsilon);
		} finally {
			for (const undo of restore.reverse()) undo();
		}
	}

	const baselineCache = new Map();
	function baselines(element) {
		if (!baselineCache.has(element)) baselineCache.set(element, measureBaselines(element));
		return baselineCache.get(element);
	}

	const measurements = [];
	function attempt(target, read) {
		try {
			read((kind, value, details = {}) => measurements.push({ ...target, kind, value, ...details }));
		} catch (error) {
			measurements.push({ ...target, reason: error.message });
		}
	}

	function collect(kind, targets, read) {
		for (const [label, setting] of Object.entries(targets)) {
			const selector = typeof setting === 'string' ? setting : setting.selector;
			const target = { label, selector };
			attempt(target, () => {
				const elements = document.querySelectorAll(selector);
				if (!elements.length) unsupported('selector matched no elements');
				elements.forEach((element, i) => attempt({ ...target, match: i + 1 }, record =>
					read(element, setting, (value, details) => record(kind, value, details))));
			});
		}
	}

	collect('baseline', text, (element, _, record) =>
		baselines(element).forEach((y, i) => record(y, { line: i + 1 })));
	collect('box', boxes, (element, { checks }, record) => {
		const rect = checkBox(element);
		for (const check of checks) record(check === 'height' ? rect.height : rect.top + window.scrollY, { check });
	});
	function hasInsetRule(shadows, edge) {
		return shadows.split(/,(?![^(]*\))/u).some(shadow => {
			if (!/\binset\b/u.test(shadow)) return false;
			// Computed shadow lengths are pixels. Ignore the computed color function.
			const lengths = shadow.replace(/[a-z-]+\([^()]*\)/giu, '')
				.match(/-?(?:\d*\.)?\d+px/gu)?.map(parseFloat) ?? [];
			const [x, y, blur = 0, spread = 0] = lengths;
			return x === 0 && (edge === 'top' ? y > 0 : y < 0) && blur === 0 && spread === 0;
		});
	}

	function dividerEdge(element, { edge, paint = 'border' }, record) {
		const rect = checkBox(element);
		const css = getComputedStyle(element);
		const top = edge === 'top';
		const thickness = parseFloat(top ? css.borderTopWidth : css.borderBottomWidth);
		const style = top ? css.borderTopStyle : css.borderBottomStyle;
		if (rect.width > 0 && thickness > 0 && !['none', 'hidden'].includes(style)) {
			record(rect[edge] + window.scrollY, { edge, paint: 'border' });
		} else if (rect.width > 0 && rect.height > 0 && paint === 'border-or-inset' && hasInsetRule(css.boxShadow, edge)) {
			// An inset rule starts on the padding-box edge.
			record(rect[edge] + (top ? thickness : -thickness) + window.scrollY, { edge, paint: 'inset-shadow' });
		} else {
			unsupported(`no supported ${edge} divider paint`);
		}
	}

	collect('divider', dividers, dividerEdge);

	for (const [label, members] of Object.entries(peers)) {
		attempt({ label }, record => {
			const readings = members.map(({ selector, line }) => {
				const matches = document.querySelectorAll(selector);
				if (matches.length !== 1) unsupported(`${selector} must match exactly one peer (found ${matches.length})`);
				const y = baselines(matches[0])[line - 1];
				if (y === undefined) unsupported(`${selector} has no measured line ${line}`);
				return { selector, line, y };
			});
			const [reference, ...rest] = readings;
			for (const { selector, line, y } of rest) {
				record('peer', y, { selector, line, reference });
			}
		});
	}

	return measurements;
}
