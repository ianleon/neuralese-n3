import type { HeroScene } from './hero/scene.ts';

export const loadHeroScene = () => import('./hero/scene.ts');

type MotionDependencies = {
	preference: MediaQueryList;
	page: Document;
	observeVisibility(element: HTMLElement, notify: (visible: boolean) => void): void;
	observeSize(element: HTMLElement, notify: () => void): void;
	requestFrame: typeof requestAnimationFrame;
	cancelFrame: typeof cancelAnimationFrame;
	pixelRatio: () => number;
	load: typeof loadHeroScene;
};

export function browserMotion(load = loadHeroScene): MotionDependencies {
	return {
		preference: matchMedia('(prefers-reduced-motion: reduce)'),
		page: document,
		observeVisibility(element, notify) {
			new IntersectionObserver(([entry]) => notify(entry.isIntersecting)).observe(element);
		},
		observeSize(element, notify) {
			new ResizeObserver(notify).observe(element);
		},
		requestFrame: (callback) => requestAnimationFrame(callback),
		cancelFrame: (id) => cancelAnimationFrame(id),
		pixelRatio: () => devicePixelRatio,
		load,
	};
}

export function controlHeroMotion(
	hero: HTMLElement,
	canvas: HTMLCanvasElement,
	button: HTMLButtonElement,
	label: HTMLElement,
	browser = browserMotion(),
) {
	let scene: HeroScene | undefined;
	let loading = false;
	let failed = false;
	let visible = false;
	let paused = false;
	let frame: number | undefined;
	let previous: number | undefined;
	let seconds = 0;
	let needsResize = true;

	const enabled = () => !failed && !browser.preference.matches;
	const inView = () => visible && !browser.page.hidden;
	const running = () => enabled() && inView() && !paused;

	function draw(active: HeroScene) {
		if (needsResize) {
			active.resize(canvas.clientWidth, canvas.clientHeight, browser.pixelRatio());
			needsResize = false;
		}
		active.draw(seconds);
	}

	function tick(active: HeroScene, now: number) {
		if (previous !== undefined) seconds += Math.min((now - previous) / 1000, 0.064);
		previous = now;
		draw(active);
		schedule(active);
	}

	function schedule(active: HeroScene) {
		frame = browser.requestFrame((now) => tick(active, now));
	}

	function stop() {
		if (frame !== undefined) browser.cancelFrame(frame);
		frame = undefined;
		previous = undefined;
	}

	function useFallback() {
		failed = true;
		stop();
		scene?.dispose();
		scene = undefined;
		update();
	}

	async function mount() {
		loading = true;
		try {
			const { createHeroScene } = await browser.load();
			if (running()) {
				scene = createHeroScene(canvas);
				draw(scene);
			}
		} catch {
			useFallback();
		} finally {
			loading = false;
			update();
		}
	}

	function update() {
		const ready = Boolean(scene) && enabled();
		hero.dataset.scene = ready ? 'webgl' : 'fallback';
		hero.dataset.motion = paused ? 'paused' : ready && running() ? 'playing' : 'idle';
		button.hidden = !ready;
		label.textContent = paused ? 'Play background' : 'Pause background';

		if (!running()) {
			stop();
		} else if (scene) {
			if (frame === undefined) schedule(scene);
		} else if (!loading) {
			void mount();
		}
	}

	canvas.addEventListener('webglcontextlost', useFallback);
	button.addEventListener('click', () => {
		paused = !paused;
		update();
	});
	browser.preference.addEventListener('change', update);
	browser.page.addEventListener('visibilitychange', update);
	browser.observeVisibility(hero, (onScreen) => {
		visible = onScreen;
		update();
	});
	browser.observeSize(canvas, () => {
		needsResize = true;
		if (scene && enabled() && inView() && paused) draw(scene);
	});
	update();
}
