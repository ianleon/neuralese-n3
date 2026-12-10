import { Line, Mesh, PerspectiveCamera, Scene, WebGLRenderer, type Material } from 'three';
import { composeAtmosphere } from './atmosphere.ts';
import { composeConstellation } from './constellation.ts';

export interface HeroScene {
	draw(seconds: number): void;
	resize(width: number, height: number, ratio: number): void;
	dispose(): void;
}

export function createHeroScene(canvas: HTMLCanvasElement, Renderer = WebGLRenderer): HeroScene {
	const renderer = new Renderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
	const scene = new Scene();
	const camera = new PerspectiveCamera(46, 1, 0.1, 50);
	const pose = composeConstellation(scene, camera);
	const animateAtmosphere = composeAtmosphere(scene);

	return {
		resize(width, height, ratio) {
			camera.aspect = width / height;
			// On phones the stage is below the copy, so center the network in that aperture.
			const compact = width <= 770;
			camera.position.set(compact ? 1.04 : 1.04 - camera.aspect * 1.83,
				compact ? -0.16 : 0.04, compact ? Math.max(7.2, 7 / camera.aspect) : 8.15);
			camera.updateProjectionMatrix();
			renderer.setPixelRatio(Math.min(ratio, 1.5));
			renderer.setSize(width, height, false);
		},
		draw(seconds) {
			pose(seconds);
			animateAtmosphere(seconds);
			renderer.render(scene, camera);
		},
		dispose() {
			scene.traverse((child) => {
				if (child instanceof Mesh || child instanceof Line) {
					child.geometry.dispose();
					// This scene creates each object with a single material.
					(child.material as Material).dispose();
				}
			});
			renderer.dispose();
		},
	};
}
