import {
	BufferGeometry, Color, Float32BufferAttribute, LineBasicMaterial, LineLoop, LineSegments, Vector3,
	type Scene,
} from 'three';
import { orbitPoint, orbits, revolution, type Point } from './orbits.ts';

const circuits = [
	{ center: [0.76, -0.43, -0.05], radius: [4.11, 1.93, 2.2], phase: 2.1, speed: 0.31, color: 0x5fe4ef },
	{ center: [1.5, -1.51, -0.5], radius: [4.24, 0.84, 2.1], phase: 0.3, speed: -0.38, color: 0x7adfe5 },
	{ center: [1.48, 0.5, -1.6], radius: [3.45, -2.27, 1.56], phase: 4.6, speed: 0.29, color: 0xffb759 },
] as const;

function ring(orbit: typeof orbits[number], color: number, opacity: number) {
	const points = Array.from({ length: 120 }, (_, i) => new Vector3(...orbitPoint(orbit, i * revolution / 120)));
	return new LineLoop(new BufferGeometry().setFromPoints(points),
		new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}

function grid() {
	const floor = -2.92;
	const points: Vector3[] = [];
	const colors: number[] = [];
	const meridian = new Color(0x265362);
	const horizon = new Color(0x09111c);
	const line = (a: Point, b: Point, near: Color, far: Color) => {
		points.push(new Vector3(...a), new Vector3(...b));
		colors.push(...near.toArray(), ...far.toArray());
	};
	for (let x = -12; x <= 14; x++) line([x, floor, 6], [x, floor, -22], meridian, horizon);
	for (let z = -22; z <= 6; z++) {
		const tone = horizon.clone().lerp(meridian, ((z + 22) / 28) ** 2);
		line([-12, floor, z], [14, floor, z], tone, tone);
	}
	const geometry = new BufferGeometry().setFromPoints(points);
	geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
	return new LineSegments(geometry, new LineBasicMaterial({
		vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false,
	}));
}

function spark(scene: Scene, circuit: typeof circuits[number], offset: number) {
	const geometry = new BufferGeometry();
	const position = new Float32BufferAttribute(new Float32Array(6 * 2 * 3), 3);
	const colors = new Float32BufferAttribute(new Float32Array(6 * 2 * 3), 3);
	const glow = new Color(circuit.color);
	for (let i = 0; i < 6; i++) {
		colors.setXYZ(i * 2, glow.r * (1 - i / 6), glow.g * (1 - i / 6), glow.b * (1 - i / 6));
		colors.setXYZ(i * 2 + 1, glow.r * (1 - (i + 1) / 6), glow.g * (1 - (i + 1) / 6), glow.b * (1 - (i + 1) / 6));
	}
	geometry.setAttribute('position', position);
	geometry.setAttribute('color', colors);
	const streak = new LineSegments(geometry, new LineBasicMaterial({
		vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false,
	}));
	streak.frustumCulled = false;
	scene.add(streak);
	return (seconds: number) => {
		const head = circuit.phase + offset + seconds * circuit.speed;
		const step = Math.sign(circuit.speed) * 0.022;
		for (let i = 0; i < position.count; i++) {
			position.setXYZ(i, ...orbitPoint(circuit, head - (Math.floor(i / 2) + i % 2) * step));
		}
		position.needsUpdate = true;
	};
}

export function composeAtmosphere(scene: Scene) {
	scene.add(grid());
	orbits.slice(1).forEach((orbit) => scene.add(ring(orbit, 0x64bad0, 0.19)));
	const sparks = circuits.flatMap((circuit) => {
		scene.add(ring(circuit, circuit.color, 0.29));
		return [spark(scene, circuit, 0), spark(scene, circuit, 2.7)];
	});
	return (seconds: number) => sparks.forEach((advance) => advance(seconds));
}
