import {
	AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, EdgesGeometry, Group,
	IcosahedronGeometry, Line, LineBasicMaterial, LineSegments, Mesh,
	MeshPhongMaterial, OctahedronGeometry, TetrahedronGeometry, Vector3,
	type PerspectiveCamera, type Scene,
} from 'three';
import { exchangeAt, movingNode, orbits, routes, transitPoint } from './orbits.ts';

const nodes = [
	{ geometry: IcosahedronGeometry, radius: 2.13, color: 0x00899f, edge: 0x77faff, spin: 0.22 },
	{ geometry: OctahedronGeometry, radius: 0.43, color: 0x047488, edge: 0x6deff7, spin: -0.43 },
	{ geometry: IcosahedronGeometry, radius: 0.66, color: 0x087c90, edge: 0x59dce6, spin: 0.48 },
	{ geometry: TetrahedronGeometry, radius: 0.69, color: 0x9a551a, edge: 0xffbc58, spin: -0.46 },
];

const nearNodes = [
	{ geometry: OctahedronGeometry, radius: 1.48, color: 0x11535e, edge: 0x36b8c8, spin: -0.16,
		position: [3.77, -1.25, 1.76] },
	{ geometry: IcosahedronGeometry, radius: 1.29, color: 0x075c70, edge: 0x40d0df, spin: 0.18,
		position: [-0.34, -2.88, 1.94] },
	{ geometry: TetrahedronGeometry, radius: 1.33, color: 0x8a481f, edge: 0xffa656, spin: 0.26,
		position: [3.75, 2.44, 0.92] },
] as const;

function crystal(spec: typeof nodes[number]) {
	const geometry = new spec.geometry(spec.radius);
	const group = new Group();
	group.add(
		new Mesh(geometry, new MeshPhongMaterial({
			color: spec.color, specular: new Color(spec.color).multiplyScalar(0.46), shininess: 30, flatShading: true,
			emissive: spec.color, emissiveIntensity: 0.10,
		})),
		new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({
			color: spec.edge, transparent: true, opacity: 0.9,
		})),
	);
	return { group, vertices: geometry.getAttribute('position'), spin: spec.spin };
}

function poseForeground(scene: Scene) {
	const foreground = nearNodes.map((spec) => {
		const { group, spin } = crystal(spec);
		group.position.fromArray(spec.position);
		scene.add(group);
		return { group, spin };
	});
	return (seconds: number) => {
		foreground.forEach(({ group, spin }, index) => {
			group.rotation.set(0.42 + seconds * spin, 0.79 + index + seconds * spin, -0.21 + seconds * spin);
		});
	};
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
		new LineBasicMaterial({ color: route.color, transparent: true, depthTest: false, depthWrite: false }),
	);
	glyph.scale.setScalar(0.20);
	glyph.renderOrder = 1;
	return { route, trail, glyph, positions };
}

function facingVertex({ group, vertices }: ReturnType<typeof crystal>, toward: Group) {
	const direction = toward.position.clone().sub(group.position).normalize();
	// Aim for the shared side of the two silhouettes and bias toward the camera.
	direction.z += 0.32;
	direction.applyQuaternion(group.quaternion.clone().invert());
	const candidate = new Vector3();
	const best = new Vector3();
	let score = -Infinity;
	for (let i = 0; i < vertices.count; i++) {
		candidate.fromBufferAttribute(vertices, i);
		const dot = candidate.dot(direction);
		if (dot > score) {
			score = dot;
			best.copy(candidate);
		}
	}
	return group.localToWorld(best).toArray();
}

function addLighting(scene: Scene) {
	const key = new DirectionalLight(0xc8fcff, 3.6);
	key.position.set(-3, 4, 3);
	const rim = new DirectionalLight(0x0db1c9, 1.55);
	rim.position.set(5, 0, -3);
	scene.add(new AmbientLight(0x80acb8, 0.38), key, rim);
}

export function composeConstellation(scene: Scene, camera: PerspectiveCamera) {
	const crystals = nodes.map(crystal);
	const channels = routes.map(channel);
	const foreground = poseForeground(scene);
	addLighting(scene);
	scene.add(...crystals.map(({ group }) => group));
	for (const { trail, glyph } of channels) scene.add(trail, glyph);

	return (seconds: number) => {
		foreground(seconds);
		crystals.forEach(({ group, spin }, index) => {
			group.position.set(...movingNode(orbits[index], seconds));
			group.rotation.set(0.53 + seconds * spin * 0.76, 0.40 + index * 0.92 + seconds * spin, 0.28 - seconds * spin * 0.43);
		});
		const { activeRoute, progress, opacity } = exchangeAt(seconds);
		channels.forEach(({ route, trail, glyph, positions }, index) => {
			const sender = crystals[route.from];
			const receiver = crystals[route.to];
			// Anchors rotate with the geometry, so each trail follows live vertices.
			const from = facingVertex(sender, receiver.group);
			const to = facingVertex(receiver, sender.group);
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
