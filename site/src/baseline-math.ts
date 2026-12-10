export const TRACK = 22;

/** Match the browser's layout precision without rounding down real content. */
function nextTrack(value: number) {
	return Math.ceil(value / TRACK) * TRACK;
}

export function trackPadding(baseline: number, height: number) {
	const before = nextTrack(baseline) - baseline;
	const after = nextTrack(height + before) - height - before;
	return { before, after };
}
