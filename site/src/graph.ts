import ForceGraph, { type LinkObject, type NodeObject } from 'force-graph';
import { agents, eventTitle, handoffs, type Selection } from './trace.ts';

type MapNode = NodeObject & { id: string; name: string; mark: string };
type MapLink = LinkObject<MapNode> & { id: string; title: string; evidence: string };
type Actions = { onAgent: (agentId: string) => void; onHandoff: (eventId: string) => void };

const colors = { ink: '#0a1420', paper: '#edf7fc', active: '#00eaf4', line: '#8db5c3', accentLine: '#61edf4', ring: '#518295' };

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
	ctx.beginPath();
	ctx.arc(x, y, radius, 0, Math.PI * 2);
}

function drawAgent(ctx: CanvasRenderingContext2D, node: MapNode, selected: boolean, scale: number, font: string) {
	const { x = 0, y = 0 } = node;
	circle(ctx, x, y, 23);
	ctx.strokeStyle = selected ? colors.accentLine : colors.ring;
	ctx.lineWidth = 1 / scale;
	ctx.stroke();
	circle(ctx, x, y, 16);
	ctx.fillStyle = selected ? colors.active : colors.ink;
	ctx.fill();
	ctx.strokeStyle = selected ? colors.accentLine : colors.ring;
	ctx.stroke();
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.font = font;
	ctx.fillStyle = selected ? colors.ink : colors.paper;
	ctx.fillText(node.mark, x, y + 1);
	ctx.lineWidth = 4;
	ctx.strokeStyle = colors.ink;
	ctx.strokeText(node.name, x, y + 33);
	ctx.fillStyle = colors.paper;
	ctx.fillText(node.name, x, y + 33);
}

function graphData() {
	return {
		nodes: agents.map((agent) => ({ ...agent })),
		links: handoffs.map(({ envelope, route, evidence }) => ({
			id: envelope.id,
			source: envelope.sender,
			target: envelope.receiver,
			title: `${eventTitle(envelope)} · N3 ${route.code}${evidence.code}`,
			evidence: evidence.code,
		})),
	};
}

export function createGraph(host: HTMLElement, actions: Actions) {
	if (!document.createElement('canvas').getContext('2d')) throw new Error('Canvas is unavailable.');
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	const type = getComputedStyle(host);
	const font = `${type.getPropertyValue('--semibold')} 12px ${type.fontFamily}`;
	let selectedAgent: string | undefined;
	const graph = new ForceGraph<MapNode, MapLink>(host)
		.nodeRelSize(16)
		.nodeLabel((node) => node.name)
		.nodeCanvasObject((node, ctx, scale) => drawAgent(ctx, node, selectedAgent === node.id, scale, font))
		.nodePointerAreaPaint((node, fill, ctx) => {
			circle(ctx, node.x!, node.y!, 25);
			ctx.fillStyle = fill;
			ctx.fill();
		})
		.linkLabel((link) => link.title)
		.linkCurvature(0.13)
		.linkDirectionalArrowLength(9)
		.linkDirectionalArrowRelPos(0.7)
		.linkDirectionalParticleWidth(2.6)
		.linkDirectionalParticleSpeed(0.003)
		.linkDirectionalParticleColor(() => colors.accentLine)
		.linkLineDash((link) => link.evidence === 'M' ? [4, 4] : null)
		.linkHoverPrecision(10)
		.enableZoomInteraction(false)
		.enablePanInteraction(false)
		.enableNodeDrag(false)
		.onNodeClick(({ id }) => actions.onAgent(id))
		.onLinkClick(({ id }) => actions.onHandoff(id))
		.d3VelocityDecay(0.5)
		.warmupTicks(110)
		.cooldownTicks(0);
	graph.d3Force('link')?.distance(152);
	graph.d3Force('charge')?.strength(-145);
	graph.graphData(graphData());

	let redrawTimer: number;
	const fit = () => {
		if (!host.clientWidth || !host.clientHeight) return;
		graph.width(host.clientWidth).height(host.clientHeight);
		graph.zoomToFit(0, 44);
		// ForceGraph throttles hit-canvas repaints. Keep frames running across
		// the first repaint after a resize even when particles are disabled.
		graph.autoPauseRedraw(false);
		clearTimeout(redrawTimer);
		redrawTimer = window.setTimeout(() => graph.autoPauseRedraw(true), 1100);
	};
	new ResizeObserver(fit).observe(host);
	graph.onEngineStop(fit);

	let current: Selection;
	const update = (next: Selection) => {
		current = next;
		selectedAgent = next.agentId;
		graph
			.linkColor((link) => link.id === next.eventId ? colors.accentLine : colors.line)
			.linkWidth((link) => link.id === next.eventId ? 2.4 : 1.3)
			.linkDirectionalParticles((link) => !motion.matches && link.id === next.eventId ? 2 : 0);
		host.dataset.motion = motion.matches ? 'reduced' : 'standard';
	};
	motion.addEventListener('change', () => update(current));
	return update;
}
