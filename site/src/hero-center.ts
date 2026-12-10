export function centerHero(hero: HTMLElement, content: HTMLElement) {
	const preference = matchMedia('(prefers-reduced-motion: reduce)');
	let previous: { width: number; height: number; top: number } | undefined;
	let animation: Animation | undefined;

	preference.addEventListener('change', () => animation?.cancel());

	// Run in the baseline scheduler, after wrapped lines and controls have settled.
	return function layout() {
		const { innerWidth: width, innerHeight: height } = window;
		hero.style.setProperty('--hero-content-size', `${content.getBoundingClientRect().height}px`);
		hero.dataset.centered = '';
		const top = content.offsetTop;
		const last = previous;
		previous = { width, height, top };

		if (last?.width !== width || preference.matches) {
			animation?.cancel();
			return;
		}
		if (last.top === top) return;

		// The new row is already in layout. Recover the old visual offset from
		// the animation still in effect, then restart from that same position.
		const visualOffset = content.getBoundingClientRect().top - hero.getBoundingClientRect().top - top;
		animation?.cancel();
		const from = last.top - top + visualOffset;
		if (last.height !== height && from !== 0) {
			animation = content.animate([{ translate: `0 ${from}px` }, { translate: '0 0' }], {
				duration: 160,
				easing: 'cubic-bezier(.2, .7, .2, 1)',
			});
		}
	};
}
