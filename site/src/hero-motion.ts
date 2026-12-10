export function controlHeroMotion(
	hero: HTMLElement,
	button: HTMLButtonElement,
	label: HTMLElement,
	preference = matchMedia('(prefers-reduced-motion: reduce)'),
	Observer = IntersectionObserver,
) {
	let visible = false;
	let paused = false;

	function update() {
		button.hidden = preference.matches;
		label.textContent = paused ? 'Play background' : 'Pause background';
		hero.dataset.motion = paused ? 'paused' : visible && !preference.matches ? 'playing' : 'idle';
	}

	button.addEventListener('click', () => {
		paused = !paused;
		update();
	});
	preference.addEventListener('change', update);
	new Observer(([entry]) => {
		visible = entry.isIntersecting;
		update();
	}).observe(hero);
	update();
}
