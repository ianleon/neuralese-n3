import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Line, LineSegments, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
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
	const nodes = scene.children.filter((item) => item instanceof Group);
	assert.equal(nodes.length, 4);
	assert(nodes.every((node) => node.children[0] instanceof Mesh));
	const paths = scene.children.filter((item) => item.constructor === Line);
	const glyphs = scene.children.filter((item) => item instanceof LineSegments);
	const checkPath = (index) => {
		const { from, to } = routes[index];
		const line = paths[index].geometry.getAttribute('position');
		const vertex = (node) => node.localToWorld(new Vector3()
			.fromBufferAttribute(node.children[0].geometry.getAttribute('position'), 0)).toArray();
		const source = vertex(nodes[from]);
		const destination = vertex(nodes[to]);
		closeTo(new Vector3().fromBufferAttribute(line, 0).toArray(), source);
		closeTo(new Vector3().fromBufferAttribute(line, line.count - 1).toArray(), destination);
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
	engine.resize(310, 480, 1);
	assert.equal(ratio, 1);
	assert(camera.position.z > 19);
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
