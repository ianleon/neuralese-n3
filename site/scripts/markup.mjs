import { renderFigures } from './figures.mjs';
import { parseWire } from '../src/n3.ts';
import { agents, eventTime, eventTitle, firstHandoff, handoffs } from '../src/trace.ts';

const escape = (text) => text.replace(/[&<>"']/g, (character) => ({
	'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function traceList() {
	const agentLinks = agents.map(({ id, name, role }) => {
		const first = firstHandoff(id);
		return `<li><a href="#event-${first.envelope.id}" data-agent="${id}" title="${role}">${name}</a></li>`;
	}).join('');
	const eventLinks = handoffs.map(({ envelope, route, evidence }) =>
		`<li><a href="#event-${envelope.id}" data-event="${envelope.id}"><span class="event-id">${envelope.id}</span><span>${eventTitle(envelope)}</span><code>N3 ${route.code}${evidence.code}</code><span aria-hidden="true">↗</span></a></li>`,
	).join('');
	return `
		<h3>Explore the trace</h3>
		<ul class="agents" aria-label="Agents">${agentLinks}</ul>
		<ol class="events" aria-label="Handoffs in order">${eventLinks}</ol>`;
}

function handoffCard({ envelope, wire, route, evidence, fields }) {
	const rows = fields.map(({ tag, label, value }) =>
		`<div><dt><code>${tag}</code> ${label}</dt><dd>${escape(value)}</dd></div>`,
	).join('');
	return `<article class="handoff" id="event-${envelope.id}" tabindex="-1">
		<div class="event-meta"><span>EVENT ${envelope.id}</span><time datetime="${envelope.timestamp}">${eventTime(envelope.timestamp)}</time></div>
		<h4>${eventTitle(envelope)}</h4>
		<p class="meta-caption">Event envelope · ${envelope.timestamp.slice(0, 10)}</p>
		<div class="wire-label"><span>RAW N3</span><span>PLAIN TEXT</span></div>
		<pre><code>${escape(wire)}</code></pre>
		<div class="decode-label">FIELD BY FIELD</div>
		<dl class="decoded">
			<div><dt><code>${route.code}</code> Route</dt><dd>${route.label}</dd></div>
			<div><dt><code>${evidence.code}</code> Evidence state</dt><dd>${evidence.label} <small>(as stated)</small></dd></div>
			${rows}
		</dl>
	</article>`;
}

function malformedExample() {
	const wire = 'N3 LV\na draft\no paper lantern pattern\nd make a dry-fit template\nc keep the original pattern unchanged';
	try {
		parseWire(wire);
	} catch (error) {
		return `<details class="rejection"><summary>See a rejected workshop payload</summary>
			<pre><code>${escape(wire)}</code></pre>
			<p><strong>Rejected.</strong> ${escape(error.message)} The parser does not infer a permission ceiling. Ask for the original Agent English.</p></details>`;
	}
	throw new Error('Expected the malformed workshop payload to be rejected.');
}

export function renderPage(template) {
	return renderFigures(template, escape)
		.replace('<!-- TRACE_LIST -->', traceList)
		.replace('<!-- HANDOFFS -->', () => handoffs.map(handoffCard).join(''))
		.replace('<!-- REJECTION -->', malformedExample);
}
