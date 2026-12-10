import { Line, Mesh, PerspectiveCamera, Scene, WebGLRenderer, type Material } from 'three';
import { composeConstellation } from './constellation.ts';

export interface HeroScene {
	draw(seconds: number): void;
	resize(width: number, height: number, ratio: number): void;
	dispose(): void;
}

export function createHeroScene(canvas: HTMLCanvasElement, Renderer = WebGLRenderer): HeroScene {
	const renderer = new Renderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
	const scene = new Scene();
	const camera = new PerspectiveCamera(38, 1, 0.1, 40);
	const pose = composeConstellation(scene, camera);

	return {
		resize(width, height, ratio) {
			camera.aspect = width / height;
			// Keep a minimum world width in tall or narrow crops.
			camera.position.z = Math.max(9.3, 12.9 / camera.aspect);
			camera.updateProjectionMatrix();
			renderer.setPixelRatio(Math.min(ratio, 1.5));
			renderer.setSize(width, height, false);
		},
		draw(seconds) {
			pose(seconds);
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
