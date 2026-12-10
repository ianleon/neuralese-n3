import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseEvent, parseTrace, parseWire } from '../src/n3.ts';

const base = 'N3 LV\na draft\no pattern\nd dry fit\nc do not cut\np may mark the copy only';
const envelope = { id: '01', sender: 'bench', receiver: 'fold', timestamp: '2042-06-07T09:10:00Z' };

test('maps every code to its meaning', () => {
	for (const [route, label] of [['P', 'Peer coordination'], ['L', 'Lead assignment'], ['R', 'Worker result to lead'], ['X', 'Worker escalation to lead']]) {
		for (const [state, meaning] of [['V', 'Verified'], ['C', 'Claimed'], ['M', 'Missing'], ['S', 'Stale'], ['U', 'Unknown']]) {
			const parsed = parseWire(base.replace('LV', route + state));
			assert.deepEqual(parsed.route, { code: route, label });
			assert.deepEqual(parsed.evidence, { code: state, label: meaning });
		}
	}
});

test('binds the envelope without deriving metadata from the N3 text', () => {
	const wire = (base + '\nf chart@8\ni wait for confirmation\nx ask Bench\nn Gauge\nw Keep  both marks, not one. ').replaceAll('\n', '\r\n') + '\r\n';
	const parsed = parseEvent({ ...envelope, unrelated: true }, wire);
	assert.deepEqual(parsed.envelope, envelope);
	assert.equal(parsed.wire, wire);
	assert.deepEqual(parsed.fields.map(({ tag }) => tag), ['a', 'o', 'd', 'c', 'p', 'f', 'i', 'x', 'n', 'w']);
	assert.deepEqual(parsed.fields.at(-1), { tag: 'w', label: 'Rationale', value: 'Keep  both marks, not one. ' });
	assert.equal(parseWire(base + '\nn Gauge').fields.length, 6);
	assert.equal(parseWire(base + '\n').fields.length, 5);
});

test('rejects malformed or ambiguous wire text with a specific reason', () => {
	const cases = [
		['N4 LV', /Line 1/], ['N3 LZ', /Line 1/], ['N3  LV', /Line 1/],
		[base + '\n\n', /Line 7/],
		[base + '\nz unknown', /unknown tag: z/], [base + '\na again', /repeats field a/],
		[base + '\nw rationale\nf chart@8', /puts field f out of order/],
		[base.replace('c do not cut', 'c   '), /Line 5/], [base.replace('c do not cut', 'C do not cut'), /Line 5/],
		[base.replace('c do not cut', 'c do not\u2028cut'), /Line 5/],
		[base.replace('c do not cut', 'c do not\rcut'), /Line 5/],
		[base.replace('c do not cut', 'c do not\tcut'), /Line 5/],
	];
	for (const [wire, reason] of cases) {
		assert.throws(() => parseWire(wire), reason);
	}
	for (const tag of ['a', 'o', 'd', 'c', 'p']) {
		assert.throws(() => parseWire(base.split('\n').filter((line) => !line.startsWith(tag + ' ')).join('\n')), new RegExp(`Missing required field ${tag}`));
	}
});

test('rejects missing or ambiguous event metadata', () => {
	for (const invalid of [null, 'envelope', [], 0]) assert.throws(() => parseEvent(invalid, base), /separate event envelope/);
	for (const invalid of [{}, { ...envelope, sender: 'Bench' }, { ...envelope, receiver: null }]) {
		assert.throws(() => parseEvent(invalid, base), /ID, sender, and receiver/);
	}
	for (const timestamp of [null, '09:10', '2042-06-07T29:10:00Z', '2042-02-31T09:10:00Z']) {
		assert.throws(() => parseEvent({ ...envelope, timestamp }, base), /valid UTC timestamp/);
	}
	assert.throws(() => parseEvent(envelope, 42), /plain text/);
});

test('joins only unambiguous trace records to known agents', () => {
	const event = { envelope, wire: base };
	assert.deepEqual(parseTrace(['bench', 'fold'], [event]), [parseEvent(envelope, base)]);
	assert.throws(() => parseTrace(['bench', 'bench'], [event]), /duplicate agent IDs/);
	assert.throws(() => parseTrace(['bench', 'fold'], [event, event]), /Duplicate event ID: 01/);
	assert.throws(() => parseTrace(['fold'], [event]), /unknown agent/);
	assert.throws(() => parseTrace(['bench'], [event]), /unknown agent/);
});

test('parses the authoritative skill example without rewriting it', () => {
	const skill = readFileSync(new URL('../../skills/neuralese-n3/SKILL.md', import.meta.url), 'utf8');
	const [, wire] = /```text\n(N3 XM[\s\S]+?)\n```/.exec(skill);
	const parsed = parseWire(wire);
	assert.equal(parsed.route.label, 'Worker escalation to lead');
	assert.equal(parsed.evidence.label, 'Missing');
	assert.equal(parsed.fields.find(({ tag }) => tag === 'f').value, 'chart@8');
	assert.equal(parsed.fields.length, 10);
});
