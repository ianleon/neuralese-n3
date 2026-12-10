export const revolution = 2 * Math.PI;

export type Point = readonly [x: number, y: number, z: number];

interface Orbit {
	center: Point;
	radius: Point;
	phase: number;
	speed: number;
}

export const orbits: readonly Orbit[] = [
	{ center: [0.25, -0.12, 0.2], radius: [0.46, 0.28, 0.39], phase: 1.6, speed: 0.55 },
	{ center: [-1.91, 0.88, -0.5], radius: [0.94, 0.54, 0.89], phase: 2.3, speed: 0.86 },
	{ center: [2.3, 0.76, 0.05], radius: [0.98, 0.75, 1.08], phase: -0.6, speed: -0.75 },
	{ center: [0.8, -1.61, 0.8], radius: [1.72, 0.45, 0.79], phase: 2.2, speed: 0.69 },
];

export function orbitPoint({ center, radius }: Orbit, angle: number): Point {
	const sine = Math.sin(angle);
	const cosine = Math.cos(angle);
	return [
		center[0] + radius[0] * cosine,
		center[1] + radius[1] * sine,
		center[2] + radius[2] * Math.sin(angle + 0.73),
	];
}

export function movingNode(orbit: Orbit, seconds: number): Point {
	return orbitPoint(orbit, orbit.phase + seconds * orbit.speed);
}

export const routes = [
	{ from: 1, to: 0, bend: 0.64, color: 0x9af8fd, glyph: 'request' },
	{ from: 0, to: 2, bend: 0.82, color: 0xffbb67, glyph: 'relay' },
	{ from: 2, to: 3, bend: -0.65, color: 0x80f5fa, glyph: 'result' },
	{ from: 3, to: 0, bend: -0.72, color: 0xffbb67, glyph: 'result' },
] as const;

const hopSeconds = 2.1;

export function exchangeAt(seconds: number) {
	const hop = (seconds + 0.52) / hopSeconds;
	const progress = hop % 1;
	const opacity = Math.min(1, progress * 8, (1 - progress) * 8);
	return { activeRoute: Math.floor(hop) % routes.length, progress, opacity };
}

export function transitPoint(from: Point, to: Point, progress: number, lift: number): Point {
	const bow = 4 * progress * (1 - progress);
	return [
		from[0] + (to[0] - from[0]) * progress,
		from[1] + (to[1] - from[1]) * progress + lift * bow,
		from[2] + (to[2] - from[2]) * progress + 0.55 * bow,
	];
}
