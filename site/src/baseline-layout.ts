import { trackPadding } from './baseline-math.ts';

const boxSelector = '[data-rhythm]';
const lineSelector = '[data-line]';

function firstLine(box: HTMLElement) {
	return box.querySelector<HTMLElement>(lineSelector) ?? box;
}

function makeProbe(box: HTMLElement) {
	const probe = document.createElement('span');
	probe.className = 'baseline-probe';
	probe.setAttribute('aria-hidden', 'true');
	firstLine(box).prepend(probe);
	return probe;
}

/** Boxes start on CSS tracks. Align their natural first line, then close the
 * box on a track without reducing its content height. Batch DOM reads/writes. */
function calibrate(root: HTMLElement) {
	const boxes = [...root.querySelectorAll<HTMLElement>(boxSelector)]
		.flatMap((box) => getComputedStyle(box).display === 'contents'
			? [...box.querySelectorAll<HTMLElement>(lineSelector)] : [box]);
	for (const box of boxes) {
		box.style.setProperty('--rhythm-before', '0px');
		box.style.setProperty('--rhythm-after', '0px');
	}

	const samples = boxes.map((box) => ({ box, probe: makeProbe(box) }));
	const corrections = samples.map(({ box, probe }) => {
		if (!probe.getClientRects().length) return;
		const { top, height } = box.getBoundingClientRect();
		return trackPadding(probe.getBoundingClientRect().top - top, height);
	});

	for (const [index, { box, probe }] of samples.entries()) {
		probe.remove();
		const correction = corrections[index];
		if (!correction) continue;
		box.style.setProperty('--rhythm-before', `${correction.before}px`);
		box.style.setProperty('--rhythm-after', `${correction.after}px`);
	}
	root.dataset.rhythmReady = '';
}

export function startBaselineLayout(root: HTMLElement, afterLayout?: () => void) {
	function layout() {
		calibrate(root);
		afterLayout?.();
	}
	let pending = false;
	function schedule() {
		if (pending) return;
		pending = true;
		delete root.dataset.rhythmReady;
		requestAnimationFrame(() => {
			pending = false;
			layout();
		});
	}

	root.addEventListener('toggle', schedule, true);
	window.addEventListener('resize', schedule);
	document.fonts.addEventListener('loadingdone', schedule);
	void document.fonts.ready.then(schedule);

	// Motion changes its control visibility asynchronously. Watch only that
	// attribute, never renderer updates or temporary baseline probes.
	const motion = root.querySelector('#hero-motion');
	if (motion) new MutationObserver(schedule).observe(motion, { attributeFilter: ['hidden'] });

	const scale = document.createElement('span');
	scale.className = 'baseline-scale';
	scale.setAttribute('aria-hidden', 'true');
	document.body.append(scale);
	new ResizeObserver(schedule).observe(scale);

	layout();
	return schedule;
}
