import {
	AmbientLight, BufferAttribute, BufferGeometry, DirectionalLight, EdgesGeometry, Group,
	IcosahedronGeometry, Line, LineBasicMaterial, LineLoop, LineSegments, Mesh,
	MeshPhongMaterial, OctahedronGeometry, TetrahedronGeometry, Vector3,
	type PerspectiveCamera, type Scene,
} from 'three';
import { exchangeAt, movingNode, orbitPoint, orbits, revolution, routes, transitPoint } from './orbits.ts';

const nodes = [
	{ geometry: IcosahedronGeometry, radius: 1.32, color: 0x24758a, edge: 0x89e9ed, spin: 0.68 },
	{ geometry: OctahedronGeometry, radius: 0.57, color: 0x2a7588, edge: 0x9fe9ec, spin: -0.86 },
	{ geometry: IcosahedronGeometry, radius: 0.72, color: 0x176072, edge: 0x72d9e0, spin: 0.91 },
	{ geometry: TetrahedronGeometry, radius: 0.68, color: 0x805531, edge: 0xffbf76, spin: -1.04 },
];

function crystal(spec: typeof nodes[number]) {
	const geometry = new spec.geometry(spec.radius);
	const group = new Group();
	group.add(
		new Mesh(geometry, new MeshPhongMaterial({
			color: spec.color, specular: 0x72cedb, shininess: 42, flatShading: true,
			emissive: spec.color, emissiveIntensity: 0.15,
		})),
		new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({
			color: spec.edge, transparent: true, opacity: 0.83,
		})),
	);
	const vertices = geometry.getAttribute('position');
	const anchor = new Vector3().fromBufferAttribute(vertices, 0);
	return { group, anchor, spin: spec.spin };
}

function orbitGuides() {
	return orbits.slice(1).map((orbit) => {
		const points = Array.from({ length: 84 }, (_, i) =>
			new Vector3(...orbitPoint(orbit, i * revolution / 84)));
		return new LineLoop(new BufferGeometry().setFromPoints(points),
			new LineBasicMaterial({ color: 0x65bccd, transparent: true, opacity: 0.23 }));
	});
}

const strokes = {
	request: [-1, 0, 0, 1, 0, 0, 0.37, 0.56, 0, 1, 0, 0, 1, 0, 0, 0.37, -0.56, 0],
	relay: [-1, 0, 0, 0, 0.68, 0, 0, 0.68, 0, 1, 0, 0, 1, 0, 0, 0, -0.68, 0, 0, -0.68, 0, -1, 0, 0],
	result: [-0.88, 0, 0, -0.23, -0.58, 0, -0.23, -0.58, 0, 0.92, 0.63, 0],
};
const samples = 25;

function channel(route: typeof routes[number]) {
	const positions = new BufferAttribute(new Float32Array(samples * 3), 3);
	const trail = new Line(new BufferGeometry().setAttribute('position', positions),
		new LineBasicMaterial({ color: route.color, transparent: true, opacity: 0.18 }));
	trail.frustumCulled = false;
	const glyph = new LineSegments(
		new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(strokes[route.glyph]), 3)),
		new LineBasicMaterial({ color: route.color, transparent: true, depthWrite: false }),
	);
	glyph.scale.setScalar(0.21);
	return { route, trail, glyph, positions };
}

function addLighting(scene: Scene) {
	const key = new DirectionalLight(0xc1fcff, 3.2);
	key.position.set(-3, 5, 5);
	const rim = new DirectionalLight(0x207c9b, 2.3);
	rim.position.set(5, 0, -3);
	scene.add(new AmbientLight(0x88bacc, 0.65), key, rim);
}

export function composeConstellation(scene: Scene, camera: PerspectiveCamera) {
	const crystals = nodes.map(crystal);
	const channels = routes.map(channel);
	addLighting(scene);
	scene.add(...crystals.map(({ group }) => group), ...orbitGuides());
	for (const { trail, glyph } of channels) scene.add(trail, glyph);
	const start = new Vector3();
	const end = new Vector3();

	return (seconds: number) => {
		crystals.forEach(({ group, spin }, index) => {
			group.position.set(...movingNode(orbits[index], seconds));
			group.rotation.set(0.38 + seconds * spin * 0.76, index * 0.92 + seconds * spin, 0.31 - seconds * spin * 0.43);
		});
		const { activeRoute, progress, opacity } = exchangeAt(seconds);
		channels.forEach(({ route, trail, glyph, positions }, index) => {
			const sender = crystals[route.from];
			const receiver = crystals[route.to];
			// Anchors rotate with the geometry, so each trail follows live vertices.
			const from = sender.group.localToWorld(start.copy(sender.anchor)).toArray();
			const to = receiver.group.localToWorld(end.copy(receiver.anchor)).toArray();
			const active = index === activeRoute;
			for (let i = 0; i < samples; i++) {
				positions.setXYZ(i, ...transitPoint(from, to, i / (samples - 1), route.bend));
			}
			positions.needsUpdate = true;
			trail.material.opacity = active ? 0.64 : 0.16;
			glyph.visible = active;
			if (active) {
				glyph.material.opacity = opacity;
				glyph.position.set(...transitPoint(from, to, progress, route.bend));
				glyph.quaternion.copy(camera.quaternion);
			}
		});
	};
}
