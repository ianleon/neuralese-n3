// Chromium Range fragments locate each visible glyph's font box. Canvas
// ascent/descent estimate its ink independently of the production CSS.
// Actual baseline phase is checked separately by rhythm.spec.mjs.
export function readInk(selector) {
	const box = document.querySelector(selector);
	const origin = box.getBoundingClientRect();
	const context = document.createElement('canvas').getContext('2d');
	const range = document.createRange();
	const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
	const lines = new Map();
	let left = Infinity;
	let right = -Infinity;
	for (let node; (node = walker.nextNode());) {
		const style = getComputedStyle(node.parentElement);
		context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		for (let index = 0; index < node.length; index++) {
			const character = node.data[index];
			if (!character.trim()) continue;
			range.setStart(node, index);
			range.setEnd(node, index + 1);
			const fragment = range.getBoundingClientRect();
			if (!fragment.width) continue;
			const metrics = context.measureText(character);
			left = Math.min(left, fragment.left - metrics.actualBoundingBoxLeft - origin.left);
			right = Math.max(right, fragment.left + metrics.actualBoundingBoxRight - origin.left);
			const baseline = fragment.top + metrics.fontBoundingBoxAscent;
			const track = Math.round((baseline + scrollY) / 30);
			const edges = lines.get(track) ?? [Infinity, -Infinity];
			edges[0] = Math.min(edges[0], baseline - metrics.actualBoundingBoxAscent - origin.top);
			edges[1] = Math.max(edges[1], baseline + metrics.actualBoundingBoxDescent - origin.top);
			lines.set(track, edges);
		}
	}
	const ordered = [...lines.entries()].sort(([left], [right]) => left - right);
	const [[, first], ...rest] = ordered;
	const last = rest.at(-1)?.[1] ?? first;
	const face = getComputedStyle(box, '::after');
	const before = face.content === '""' ? parseFloat(face.top) : 0;
	const after = face.content === '""' ? parseFloat(face.bottom) : 0;
	return {
		top: origin.top + scrollY,
		height: origin.height,
		leading: parseFloat(getComputedStyle(box).lineHeight),
		raw: [first[0], origin.height - last[1]],
		inlineAir: [left, origin.width - right],
		air: [first[0] - before, origin.height - last[1] - after],
		face: [before, after],
		lines: ordered.map(([track]) => track),
		painted: face.content === '""' && (face.backgroundColor !== 'rgba(0, 0, 0, 0)' || face.boxShadow !== 'none'),
		pointerEvents: face.pointerEvents,
	};
}
