import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { formatReport, runAudit, score, validateConfig } from './audit.mjs';
import { measurePage } from './measure.mjs';

const cli = fileURLToPath(new URL('../baseline-audit.mjs', import.meta.url));
const exec = promisify(execFile);
const config = {
	phase: 17, // 16px Arial centered in a 22px line box in Chromium.
	text: { Copy: '#copy' },
	boxes: { Card: { selector: '#card', checks: ['top', 'height'] } },
	dividers: { Rule: { selector: '#rule', edge: 'bottom' } },
	peers: { Row: [{ selector: '#left', line: 1 }, { selector: '#right', line: 1 }] },
};

function fixture(drift = false) {
	return `<!doctype html><meta charset="utf-8">
		<style>
			body { margin: 0; padding-top: 17px; font: 16px/22px Arial; }
			p { margin: 0; }
			#copy { position:absolute; top:${drift ? 43 : 45}px; width: 100px; line-height: ${drift ? 25 : 22}px; }
			#card { margin-top: 22px; height: ${drift ? 25 : 22}px; }
			#rule { position: absolute; top: ${drift ? 104 : 101}px; width: 32px; border-bottom: 4px solid; }
			#row { position: absolute; top: 132px; display: flex; gap: 22px; }
			#right { margin-top: ${drift ? 4 : 0}px; }
		</style>
		<div id="card"></div><div id="rule"></div>
		<p id="copy">First words then extra words</p>
		<div id="row"><p id="left">Left</p><p id="right">Right</p></div>
		<details><summary>Extra</summary><p id="extra">Opened</p></details>`;
}

async function withServer(callback) {
	const requests = [];
	const server = createServer((request, response) => {
		requests.push(request.url);
		if (request.url === '/dropped') {
			request.socket.destroy();
		} else if (request.url === '/network') {
			response.writeHead(200, { 'Content-Type': 'text/html' }).end(`${fixture()}<script>
				const socket = new WebSocket('ws://' + location.host + '/socket');
				const closed = new Promise(resolve => socket.addEventListener('close', resolve, { once: true }));
				Promise.allSettled([
					closed, fetch('/dropped'), fetch('/write', { method: 'POST' }),
					fetch('http://localhost:' + location.port + '/external'),
				]).then(() => { document.querySelector('#copy').dataset.ready = ''; });
			</script>`);
		} else if (request.url === '/absent') {
			response.writeHead(404).end();
		} else if (request.url === '/redirect') {
			response.writeHead(302, { location: '/pass' }).end();
		} else {
			response.writeHead(200, { 'Content-Type': 'text/html' }).end(fixture(request.url === '/drift'));
		}
	});
	server.on('upgrade', (request, socket) => {
		requests.push(request.url);
		socket.destroy();
	});
	await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
	try {
		await callback(`http://127.0.0.1:${server.address().port}`, requests);
	} finally {
		await new Promise(resolve => server.close(resolve));
	}
}

test('grid scoring uses phase for coordinates, not length or peer alignment', () => {
	const settings = { pitch: 22, phase: 3, tolerance: 0.5 };
	assert.equal(score(settings, { kind: 'baseline', value: -18.5 }).status, 'pass');
	assert.equal(score(settings, { kind: 'baseline', value: 21 }).drift, -4);
	assert.equal(score(settings, { kind: 'box', check: 'height', value: 47 }).drift, 3);
	assert.equal(score(settings, { kind: 'peer', value: 25, reference: { y: 27 } }).drift, -2);
	assert.equal(score(settings, { reason: 'no match' }).status, 'unsupported');
});

test('config rejects malformed, missing and ambiguous audit inputs', () => {
	const defaults = validateConfig({ text: { Title: 'h1' } });
	assert.equal(defaults.pitch, 22);
	assert.equal(defaults.phase, 0);
	assert.equal(defaults.tolerance, 0.5);
	assert.deepEqual(defaults.viewports, [{ width: 1440, height: 1120 }]);
	assert.throws(() => validateConfig(null), /JSON object/);
	assert.throws(() => validateConfig({}), /one target/);
	for (const input of [
		{ typo: 1 }, { pitch: 0 }, { phase: Infinity }, { tolerance: 11 },
		{ viewports: [{ width: -1, height: 500 }] }, { text: [] }, { text: { bad: ' ' } },
		{ boxes: { bad: { selector: 'h1', checks: ['bottom'] } } },
		{ dividers: { bad: { selector: 'hr', edge: 'center' } } },
		{ dividers: { bad: { selector: 'hr', edge: 'top', paint: 'gradient' } } },
		{ peers: { bad: [{ selector: 'h1', line: 0 }, { selector: 'h2', line: 1 }] } },
		{ state: { openDetails: 'details' } },
	]) assert.throws(() => validateConfig({ ...config, ...input }), /Invalid configuration/);
});

test('CLI returns zero on a measured pass and reports later-line drift plus three other failure types', async () => {
	await withServer(async origin => {
		const scratch = await mkdtemp(join(tmpdir(), 'baseline-audit-fixture.'));
		try {
			const profile = join(scratch, 'profile.json');
			await writeFile(profile, JSON.stringify({ ...config, viewports: [{ width: 700, height: 500 }] }));
			const result = await exec(process.execPath, [cli, `${origin}/pass`, profile, '--json']);
			const report = JSON.parse(result.stdout);
			assert.deepEqual(report.totals, { pass: 7, fail: 0, unsupported: 0 });
			assert.deepEqual(report.runs[0].measurements.filter(m => m.kind === 'baseline').map(m => m.value), [61, 83, 105]);

			await writeFile(profile, JSON.stringify({ ...config, text: {}, state: { openDetails: ['details'], waitFor: '#extra' } }));
			const human = await exec(process.execPath, [cli, `${origin}/pass`, profile]);
			assert.match(human.stdout, /4 passed, 0 drifted, 0 unsupported/);
			// The drift fixture compensates its first baseline but retains the 25px line advance.
			await writeFile(profile, JSON.stringify(config));
			await assert.rejects(exec(process.execPath, [cli, `${origin}/drift`, profile, '--json']), error => {
				assert.equal(error.code, 1);
				const failed = JSON.parse(error.stdout);
				const measurements = failed.runs[0].measurements;
				assert.deepEqual(measurements.filter(m => m.kind === 'baseline').map(m => m.drift), [0, 3, 6]);
				for (const [kind, check, drift] of [['box', 'height', 3], ['divider', undefined, 3], ['peer', undefined, 4]]) {
					assert.equal(measurements.find(m => m.kind === kind && m.check === check).drift, drift);
				}
				assert.match(formatReport(failed), /line 2 .*drift \+3\.000px/);
				assert.match(formatReport(failed), /vs #left line 1/);
				return true;
			});
			await assert.rejects(exec(process.execPath, [cli, 'file:///path', profile]), { code: 2 });
			await assert.rejects(exec(process.execPath, [cli]), { code: 2 });
			assert.match((await exec(process.execPath, [cli, '--help'])).stdout, /Usage:/);
			await assert.rejects(runAudit(`${origin}/absent`, config), /404/);
			await assert.rejects(runAudit(`${origin}/redirect`, config), /ERR_FAILED/);
			await assert.rejects(runAudit(`${origin}/pass`, { ...config, state: { openDetails: ['#copy'] } }), /must match only/);
		} finally {
			await rm(scratch, { force: true, recursive: true });
		}
	});
});

test('navigation blocks writes, off-origin fetches and sockets without preventing measurement', async () => {
	await withServer(async (origin, requests) => {
		const report = await runAudit(`${origin}/network`, { ...config, state: { waitFor: '#copy[data-ready]' } });
		assert.deepEqual(report.totals, { pass: 7, fail: 0, unsupported: 0 });
		assert.ok(requests.includes('/dropped'));
		for (const blocked of ['/write', '/external', '/socket']) assert.ok(!requests.includes(blocked), blocked);
	});
});

test('browser probes measure wrapped and mixed-style text, preserve node identity and reject unsupported geometry', async () => {
	const browser = await chromium.launch({ executablePath: process.env.BASELINE_AUDIT_CHROMIUM });
	try {
		const page = await browser.newPage();
		await page.setContent(`<!doctype html><style>
			body { margin:0; font:16px/22px Arial; height:1800px }
			#copy { margin:440px 0 0; width:100px }
			#mutation:has(> span) { padding-top: 6px }
			#shift:has(> span) { letter-spacing: 2px }
			#generated::before { content:'generated' }
		</style>
		<p id="copy">First words <strong>then extra</strong> words</p>
		<p id="single">A</p><p id="empty"></p><p id="generated">X</p>
		<p id="mutation">Probes change box geometry</p><p id="shift">Probes change glyph geometry</p>
		<div id="inset" style="position:absolute;top:45px;width:40px;height:22px;
			box-shadow:0 0 4px black,inset 0 3px rgba(0,0,0,.8),inset 0 -2px rgba(0,0,0,.8)"></div>
		<div id="blur" style="position:absolute;top:45px;width:40px;height:22px;
			box-shadow:inset 0 3px 2px black"></div>
		<p id="hidden" hidden>X</p><p id="editable" contenteditable>X</p>
		<div id="transform" style="translate:0 1px">X</div>
		<div id="sticky" style="position:sticky;top:0">X</div>
		<div id="nested"><div>Block child</div></div><svg></svg>`);
		await page.evaluate(() => {
			window.scrollTo(0, 400);
			window.original = document.querySelector('#copy').firstChild;
			window.before = document.body.innerHTML;
		});
		const result = await page.evaluate(measurePage, {
			text: { Copy: '#copy', Single: '#single', Missing: '.missing', Empty: '#empty', Invalid: '[x=',
				Generated: '#generated', Mutation: '#mutation', Shift: '#shift', Editable: '#editable', Nested: '#nested', Transformed: '#transform', Sticky: '#sticky', SVG: 'svg' },
			boxes: { Hidden: { selector: '#hidden', checks: ['height'] } },
			dividers: {
				MissingBorder: { selector: '#copy', edge: 'top' },
				Top: { selector: '#inset', edge: 'top', paint: 'border-or-inset' },
				Bottom: { selector: '#inset', edge: 'bottom', paint: 'border-or-inset' },
				Blur: { selector: '#blur', edge: 'top', paint: 'border-or-inset' },
			},
			peers: { AbsentLine: [{ selector: '#single', line: 2 }, { selector: '#copy', line: 1 }],
				AbsentPeer: [{ selector: '#missing', line: 1 }, { selector: '#copy', line: 1 }] },
		});
		assert.deepEqual(result.filter(r => r.label === 'Copy').map(r => r.value), [456, 478, 500]);
		assert.ok(result.find(r => r.label === 'Single').value > 500);
		for (const label of ['Missing', 'Empty', 'Invalid', 'Generated', 'Mutation', 'Nested', 'Transformed', 'Sticky', 'SVG',
			'Shift', 'Editable', 'Hidden', 'Blur', 'MissingBorder', 'AbsentLine', 'AbsentPeer']) {
			assert.ok(result.find(r => r.label === label).reason, label);
		}
		assert.deepEqual(result.filter(r => r.paint === 'inset-shadow').map(r => r.value), [45, 67]);
		assert.ok(await page.evaluate(() => document.querySelector('#copy').firstChild === window.original &&
			document.body.innerHTML === window.before));
	} finally {
		await browser.close();
	}
});
