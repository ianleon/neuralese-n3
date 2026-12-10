import './main.css';
import './figures.css';
import { startBaselineLayout } from './baseline-layout.ts';
import { centerHero } from './hero-center.ts';
import { controlHeroMotion } from './hero-motion.ts';
import { revealFigures } from './figures-reveal.ts';
import { copyCommand } from './copy-command.ts';
import { agentName, eventTitle, firstHandoff, handoffs, type Selection } from './trace.ts';

const hero = document.querySelector<HTMLElement>('.hero')!;
const heroContent = document.querySelector<HTMLElement>('.hero-content')!;
const refreshRhythm = startBaselineLayout(document.documentElement, centerHero(hero, heroContent));

controlHeroMotion(
	hero,
	document.querySelector<HTMLCanvasElement>('.hero-scene')!,
	document.querySelector<HTMLButtonElement>('#hero-motion')!,
	document.querySelector<HTMLElement>('#hero-motion span')!,
);

const eventLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-event]'));
const agentLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-agent]'));
const cards = Array.from(document.querySelectorAll<HTMLElement>('.handoff'));
const status = document.querySelector<HTMLElement>('#selection-status')!;
let selection: Selection;
let updateGraph: ((selection: Selection) => void) | undefined;

function markCurrent(link: HTMLAnchorElement, active: boolean) {
	if (active) link.setAttribute('aria-current', 'true');
	else link.removeAttribute('aria-current');
}

function select(next: Selection, focus = false) {
	selection = next;
	const card = cards.find((item) => item.id === `event-${next.eventId}`)!;
	const handoff = handoffs.find(({ envelope }) => envelope.id === next.eventId)!;
	for (const item of cards) item.hidden = item !== card;
	for (const link of eventLinks) markCurrent(link, link.dataset.event === next.eventId);
	for (const link of agentLinks) markCurrent(link, link.dataset.agent === next.agentId);
	const selectedAgent = next.agentId && agentName(next.agentId);
	status.textContent = `${selectedAgent ? `${selectedAgent} selected. ` : ''}Showing event ${next.eventId}, ${eventTitle(handoff.envelope)}.`;
	updateGraph?.(next);
	refreshRhythm();
	if (focus) card.focus();
}

function selectAgent(agentId: string, focus = false) {
	const handoff = firstHandoff(agentId);
	select({ eventId: handoff.envelope.id, agentId }, focus);
}

function selectFromHash() {
	const current = handoffs.find(({ envelope }) => location.hash === `#event-${envelope.id}`);
	if (current) select({ eventId: current.envelope.id });
	return Boolean(current);
}

function activate(link: HTMLAnchorElement, action: () => void) {
	link.addEventListener('click', (event) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		action();
	});
}

for (const link of eventLinks) activate(link, () => select({ eventId: link.dataset.event! }, true));
for (const link of agentLinks) activate(link, () => selectAgent(link.dataset.agent!, true));
window.addEventListener('hashchange', selectFromHash);
if (!selectFromHash()) select({ eventId: handoffs[0].envelope.id });

const host = document.querySelector<HTMLElement>('#graph')!;
const note = document.querySelector<HTMLElement>('#graph-note')!;
const jump = document.querySelector<HTMLAnchorElement>('#inspect-selection')!;
jump.hidden = false;
activate(jump, () => select(selection, true));
mountGraph();
revealFigures(document.querySelectorAll('[data-figures-reveal]'));

async function mountGraph() {
	try {
		const { createGraph } = await import('./graph.ts');
		updateGraph = createGraph(host, {
			onAgent: selectAgent,
			onHandoff: (eventId) => select({ eventId }),
		});
		updateGraph(selection);
		host.dataset.ready = 'true';
		note.hidden = true;
	} catch {
		host.hidden = true;
		note.textContent = 'The network map could not load. The trace list and handoff inspector still work.';
	}
	refreshRhythm();
}


const installCommand = document.querySelector<HTMLElement>('#install-command')!;
const copyButton = document.querySelector<HTMLButtonElement>('#copy-install')!;
const copyStatus = document.querySelector<HTMLElement>('#copy-status')!;
copyButton.hidden = false;
refreshRhythm();
copyButton.addEventListener('click', async () => {
	copyStatus.textContent = await copyCommand(installCommand.textContent!, navigator.clipboard, selectInstallCommand);
	refreshRhythm();
});

function selectInstallCommand() {
	const range = document.createRange();
	range.selectNodeContents(installCommand);
	const highlight = window.getSelection()!;
	highlight.removeAllRanges();
	highlight.addRange(range);
}
