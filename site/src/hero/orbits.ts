export const revolution = 2 * Math.PI;

export type Point = readonly [x: number, y: number, z: number];

interface Orbit {
	center: Point;
	radius: Point;
	phase: number;
	speed: number;
}

export const orbits: readonly Orbit[] = [
	{ center: [1.05, 0.03, 0.15], radius: [0.32, 0.23, 0.36], phase: 1.6, speed: 0.48 },
	{ center: [-0.93, 1.44, -2.2], radius: [0.76, 0.52, 0.82], phase: 2.3, speed: 0.65 },
	{ center: [4.1, 1.25, -2.9], radius: [0.86, 0.69, 1.18], phase: -0.6, speed: -0.64 },
	{ center: [2.7, -2.18, -0.52], radius: [1.22, 0.35, 0.95], phase: 2.2, speed: 0.62 },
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
	{ from: 1, to: 0, bend: 0.98, color: 0x9af8fd, glyph: 'request' },
	{ from: 0, to: 2, bend: 1.32, color: 0xffbb67, glyph: 'relay' },
	{ from: 2, to: 3, bend: -0.48, color: 0x80f5fa, glyph: 'result' },
	{ from: 3, to: 0, bend: -0.58, color: 0xffbb67, glyph: 'result' },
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
