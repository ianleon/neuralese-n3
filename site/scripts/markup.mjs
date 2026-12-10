import { renderFigures } from './figures.mjs';
import { parseWire } from '../src/n3.ts';
import { agents, eventTime, eventTitle, firstHandoff, handoffs } from '../src/trace.ts';

const escape = (text) => text.replace(/[&<>"']/g, (character) => ({
	'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function traceList() {
	const agentLinks = agents.map(({ id, name, role }) => {
		const first = firstHandoff(id);
		return `<li><a href="#event-${first.envelope.id}" data-agent="${id}" data-rhythm data-face title="${role}">${name}</a></li>`;
	}).join('');
	const eventLinks = handoffs.map(({ envelope, route, evidence }) =>
		`<li><a href="#event-${envelope.id}" data-event="${envelope.id}" data-rhythm data-face><span class="event-id" data-line>${envelope.id}</span><span data-line>${eventTitle(envelope)}</span><code data-line>N3 ${route.code}${evidence.code}</code><span data-line aria-hidden="true">↗</span></a></li>`,
	).join('');
	return `<h3 data-rhythm>Explore the trace</h3>
		<ul class="agents" data-box aria-label="Agents">${agentLinks}</ul>
		<ol class="events" data-box aria-label="Handoffs in order">${eventLinks}</ol>`;
}

function handoffCard({ envelope, wire, route, evidence, fields }) {
	const rows = fields.map(({ tag, label, value }) =>
		`<div data-rhythm><dt data-line><code>${tag}</code> ${label}</dt><dd data-line>${escape(value)}</dd></div>`,
	).join('');
	return `<article class="handoff" data-box id="event-${envelope.id}" tabindex="-1">
		<div class="event-meta" data-rhythm><span data-line>EVENT ${envelope.id}</span><time data-line datetime="${envelope.timestamp}">${eventTime(envelope.timestamp)}</time></div>
		<h4 data-rhythm>${eventTitle(envelope)}</h4>
		<p class="meta-caption" data-rhythm>Event envelope · ${envelope.timestamp.slice(0, 10)}</p>
		<div class="wire-label" data-rhythm data-face><span data-line>RAW N3</span><span data-line>PLAIN TEXT</span></div>
		<pre data-rhythm data-face><code>${escape(wire)}</code></pre>
		<div class="decode-label" data-rhythm>FIELD BY FIELD</div>
		<dl class="decoded" data-box>
			<div data-rhythm><dt data-line><code>${route.code}</code> Route</dt><dd data-line>${route.label}</dd></div>
			<div data-rhythm><dt data-line><code>${evidence.code}</code> Evidence state</dt><dd data-line>${evidence.label} <small>(as stated)</small></dd></div>
			${rows}
		</dl>
	</article>`;
}

function malformedExample() {
	const wire = 'N3 LV\na draft\no paper lantern pattern\nd make a dry-fit template\nc keep the original pattern unchanged';
	try {
		parseWire(wire);
	} catch (error) {
		return `<details class="rejection" data-box><summary data-rhythm><span data-line>See a rejected workshop payload</span></summary>
			<pre data-rhythm data-face><code>${escape(wire)}</code></pre>
			<p data-rhythm><strong>Rejected.</strong> ${escape(error.message)} The parser does not infer a permission ceiling. Ask for the original Agent English.</p></details>`;
	}
	throw new Error('Expected the malformed workshop payload to be rejected.');
}

export function renderPage(template) {
	return renderFigures(template, escape)
		.replace('<!-- TRACE_LIST -->', traceList)
		.replace('<!-- HANDOFFS -->', () => handoffs.map(handoffCard).join(''))
		.replace('<!-- REJECTION -->', malformedExample);
}
