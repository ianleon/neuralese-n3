import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Line, LineLoop, LineSegments, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createHeroScene } from '../src/hero/scene.ts';
import { exchangeAt, movingNode, orbits, orbitPoint, revolution, routes, transitPoint } from '../src/hero/orbits.ts';

function closeTo(actual, expected) {
	assert.equal(actual.length, expected.length);
	actual.forEach((value, i) => assert(Math.abs(value - expected[i]) < 1e-6, `${value} vs ${expected[i]}`));
}

test('each node has periodic depth, a distinct phase and movement in its own direction', () => {
	for (const orbit of orbits) {
		closeTo(movingNode(orbit, 0), orbitPoint(orbit, orbit.phase + revolution));
		closeTo(movingNode(orbit, 1.5), orbitPoint(orbit, orbit.phase + 1.5 * orbit.speed));
		assert(Math.abs(movingNode(orbit, 0)[2] - movingNode(orbit, 1.5)[2]) > 0.1);
	}
	assert.deepEqual(orbits.map(({ speed }) => Math.sign(speed)), [1, 1, -1, 1]);
});

test('a symbol bows in depth and returns through the receiver chain before the cycle wraps', () => {
	const from = [1, 2, 3];
	const to = [5, 4, -1];
	assert.deepEqual(transitPoint(from, to, 0, 2), from);
	assert.deepEqual(transitPoint(from, to, 1, 2), to);
	closeTo(transitPoint(from, to, 0.5, 2), [3, 5, 1.55]);
	const phases = [0.53, 2.63, 4.73, 6.83, 8.93].map(exchangeAt);
	assert.deepEqual(phases.map(({ activeRoute }) => activeRoute), [0, 1, 2, 3, 0]);
	for (const phase of phases) closeTo([phase.progress, phase.opacity], [0.5, 1]);
	assert(exchangeAt(1.56).opacity < 0.1);
	assert.deepEqual(routes.map(({ from, to }) => [from, to]), [[1, 0], [0, 2], [2, 3], [3, 0]]);
});

test('renderer frames use a perspective camera, mesh facets and moving vertex anchors', () => {
	const canvas = {};
	let capture;
	let ratio;
	let size;
	let disposed = false;
	class Renderer {
		constructor(options) {
			assert.deepEqual(options, { canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
		}
		setPixelRatio(value) { ratio = value; }
		setSize(...args) { size = args; }
		render(scene, camera) { capture = { scene, camera }; }
		dispose() { disposed = true; }
	}
	const engine = createHeroScene(canvas, Renderer);
	engine.resize(640, 480, 3);
	assert.equal(ratio, 1.5);
	assert.deepEqual(size, [640, 480, false]);
	engine.draw(0.53);
	const { scene, camera } = capture;
	assert(scene instanceof Scene);
	assert(camera instanceof PerspectiveCamera);
	assert.equal(camera.aspect, 4 / 3);
	const meshes = scene.children.filter((item) => item instanceof Group);
	assert.equal(meshes.length, 7);
	const foreground = meshes.slice(0, 3);
	const nodes = meshes.slice(3);
	assert(foreground.every((node) => node.position.z > 0.8));
	assert(nodes.every((node) => node.children[0] instanceof Mesh));
	const paths = scene.children.filter((item) => item.constructor === Line);
	const glyphs = scene.children.filter((item) => item instanceof LineSegments && item.renderOrder === 1);
	const rings = scene.children.filter((item) => item instanceof LineLoop);
	const streaks = scene.children.filter((item) => item instanceof LineSegments && !item.frustumCulled);
	assert.equal(rings.length, 6);
	assert.equal(streaks.length, 6);
	const firstSpark = (streak) => new Vector3().fromBufferAttribute(streak.geometry.getAttribute('position'), 0);
	const initialSparkPositions = streaks.map(firstSpark);
	const checkPath = (index) => {
		const { from, to } = routes[index];
		const line = paths[index].geometry.getAttribute('position');
		const checkVertex = (node, neighbor, end) => {
			const endpoint = new Vector3().fromBufferAttribute(line, end);
			const direction = neighbor.position.clone().sub(node.position).normalize();
			direction.z += 0.32;
			const vertices = node.children[0].geometry.getAttribute('position');
			const alignment = (world) => world.clone().sub(node.position).dot(direction);
			const scores = Array.from({ length: vertices.count }, (_, i) => {
				const vertex = node.localToWorld(new Vector3().fromBufferAttribute(vertices, i));
				return { distance: vertex.distanceTo(endpoint), score: alignment(vertex) };
			});
			assert(Math.min(...scores.map(({ distance }) => distance)) < 1e-6);
			closeTo([alignment(endpoint)], [Math.max(...scores.map(({ score }) => score))]);
			return endpoint.toArray();
		};
		const source = checkVertex(nodes[from], nodes[to], 0);
		const destination = checkVertex(nodes[to], nodes[from], line.count - 1);
		assert.deepEqual(glyphs.map(({ visible }) => visible), [0, 1, 2, 3].map((i) => i === index));
		closeTo(glyphs[index].position.toArray(), transitPoint(source, destination, 0.5, routes[index].bend));
	};
	checkPath(0);
	const initial = nodes.map((node) => [node.position.clone(), node.quaternion.clone()]);
	engine.draw(2.63);
	checkPath(1);
	engine.draw(4.73);
	checkPath(2);
	engine.draw(6.83);
	checkPath(3);
	nodes.forEach((node, i) => {
		assert(node.position.distanceTo(initial[i][0]) > 0.2);
		assert(node.quaternion.angleTo(initial[i][1]) > 0.5);
	});
	streaks.forEach((streak, i) => assert(firstSpark(streak).distanceTo(initialSparkPositions[i]) > 0.5));

	for (const [width, height, compact] of [[1440, 734, false], [390, 220, true]]) {
		engine.resize(width, height, 1);
		camera.updateMatrixWorld();
		for (const [index, seconds] of [0.53, 2.63, 4.73, 6.83].entries()) {
			engine.draw(seconds);
			const center = nodes[0].position.clone().project(camera);
			assert(center.x > (compact ? -0.15 : 0.36) && center.x < (compact ? 0.15 : 0.66));
			const glyph = glyphs[index].position.clone().project(camera);
			assert(Math.abs(glyph.x) < 0.97 && Math.abs(glyph.y) < 0.92,
				`route ${index} at ${width}px projects to ${glyph.toArray()}`);
		}
	}
	engine.resize(310, 480, 1);
	assert.equal(ratio, 1);
	assert(camera.position.z > 10);
	const releases = [];
	let resources = 0;
	scene.traverse((child) => {
		if (child instanceof Mesh || child instanceof Line) {
			child.geometry.addEventListener('dispose', () => releases.push(child.geometry));
			child.material.addEventListener('dispose', () => releases.push(child.material));
			resources += 2;
		}
	});
	engine.dispose();
	assert(disposed);
	assert.equal(new Set(releases).size, resources);
});
