const routes = {
	P: 'Peer coordination',
	L: 'Lead assignment',
	R: 'Worker result to lead',
	X: 'Worker escalation to lead',
} as const;

const evidenceStates = {
	V: 'Verified',
	C: 'Claimed',
	M: 'Missing',
	S: 'Stale',
	U: 'Unknown',
} as const;

const fields = [
	['a', 'Action requested or reported'],
	['o', 'Object or exact target'],
	['d', 'Decision or outcome'],
	['c', 'Constraints'],
	['p', 'Permission ceiling'],
	['f', 'Evidence reference and revision'],
	['i', 'Condition and resulting action'],
	['x', 'Escalation and owner'],
	['n', 'Next owner'],
	['w', 'Rationale'],
] as const;

const requiredFields = fields.slice(0, 5);

type Route = keyof typeof routes;
type Evidence = keyof typeof evidenceStates;
type Field = (typeof fields)[number];
type Envelope = Readonly<{ id: string; sender: string; receiver: string; timestamp: string }>;

export type Handoff = ReturnType<typeof parseEvent>;

export function parseWire(wire: string) {
	const lines = wire.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
	const header = /^N3 ([PLRX])([VCMSU])$/.exec(lines[0]);
	if (!header) throw new Error('Line 1 must be N3 followed by one route code and one evidence code.');

	const values = new Map<Field[0], string>();
	let lastIndex = -1;
	for (const [offset, line] of lines.slice(1).entries()) {
		const lineNumber = offset + 2;
		const match = /^([a-z]) ([^\r\n\u0000-\u001f\u007f\u0085\u2028\u2029]+)$/.exec(line);
		if (!match || !match[2].trim()) throw new Error(`Line ${lineNumber} must be a lowercase tag and a nonblank single-line value.`);
		const index = fields.findIndex(([tag]) => tag === match[1]);
		if (index === -1) throw new Error(`Line ${lineNumber} has an unknown tag: ${match[1]}.`);
		const [tag] = fields[index];
		if (values.has(tag)) throw new Error(`Line ${lineNumber} repeats field ${tag}.`);
		if (index <= lastIndex) throw new Error(`Line ${lineNumber} puts field ${tag} out of order.`);
		values.set(tag, match[2]);
		lastIndex = index;
	}

	for (const [tag] of requiredFields) {
		if (!values.has(tag)) throw new Error(`Missing required field ${tag}.`);
	}

	return {
		route: { code: header[1] as Route, label: routes[header[1] as Route] },
		evidence: { code: header[2] as Evidence, label: evidenceStates[header[2] as Evidence] },
		fields: Array.from(values, ([tag, value]) => ({
			tag,
			label: fields.find(([candidate]) => candidate === tag)![1],
			value,
		})),
	};
}

function readEnvelope(value: unknown): Envelope {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error('A separate event envelope is required.');
	}
	const record = value as Record<string, unknown>;
	const { id, sender, receiver, timestamp } = record;
	if (!isIdentifier(id) || !isIdentifier(sender) || !isIdentifier(receiver)) {
		throw new Error('The event envelope needs an ID, sender, and receiver using lowercase trace identifiers.');
	}
	if (typeof timestamp !== 'string' || !isUtcTimestamp(timestamp)) {
		throw new Error('The event envelope needs a valid UTC timestamp (YYYY-MM-DDTHH:mm:ssZ).');
	}
	return { id, sender, receiver, timestamp };
}

function isIdentifier(value: unknown): value is string {
	return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isUtcTimestamp(value: string) {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
	const date = new Date(value);
	return !Number.isNaN(date.valueOf()) && date.toISOString().replace('.000Z', 'Z') === value;
}

export function parseEvent(envelope: unknown, wire: unknown) {
	const metadata = readEnvelope(envelope);
	if (typeof wire !== 'string') throw new Error('The N3 payload must be plain text.');
	return { envelope: metadata, wire, ...parseWire(wire) };
}

export function parseTrace(
	agentIds: readonly string[],
	events: readonly { envelope: unknown; wire: unknown }[],
) {
	const knownAgents = new Set(agentIds);
	if (knownAgents.size !== agentIds.length) throw new Error('The trace has duplicate agent IDs.');
	const seenEvents = new Set<string>();
	return events.map(({ envelope, wire }) => {
		const handoff = parseEvent(envelope, wire);
		const { id, sender, receiver } = handoff.envelope;
		if (seenEvents.has(id)) throw new Error(`Duplicate event ID: ${id}.`);
		if (!knownAgents.has(sender) || !knownAgents.has(receiver)) {
			throw new Error(`Event ${id} refers to an unknown agent.`);
		}
		seenEvents.add(id);
		return handoff;
	});
}
