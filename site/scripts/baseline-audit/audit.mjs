import { chromium } from '@playwright/test';
import { measurePage, openDetails, waitForFonts } from './measure.mjs';

export function validateConfig(raw) {
	const require = (ok, description) => {
		if (!ok) throw new Error(`Invalid configuration: ${description}`);
	};
	const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
	const selector = value => typeof value === 'string' && value.trim().length > 0;
	const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
	require(object(raw), 'expected a JSON object');
	const {
		pitch = 22, phase = 0, tolerance = 0.5,
		viewports = [{ width: 1440, height: 1120 }],
		text = {}, boxes = {}, dividers = {}, peers = {}, state = {},
	} = raw;
	require(Object.keys(raw).every(key => ['pitch', 'phase', 'tolerance', 'viewports', 'text', 'boxes', 'dividers', 'peers', 'state'].includes(key)), 'unknown top-level key');
	require(Number.isFinite(pitch) && pitch > 0, 'pitch must be a positive CSS pixel value');
	require(Number.isFinite(phase), 'phase must be a finite document y');
	require(Number.isFinite(tolerance) && tolerance >= 0 && tolerance < pitch / 2,
		'tolerance must be nonnegative and less than half the pitch');
	require(Array.isArray(viewports) && viewports.length && viewports.every(viewport =>
		object(viewport) && positiveInteger(viewport.width) && positiveInteger(viewport.height)),
		'viewports must contain positive integer width and height');

	const targets = { text, boxes, dividers, peers };
	for (const [kind, entries] of Object.entries(targets)) {
		require(object(entries), `${kind} must be an object of named targets`);
	}
	require(Object.values(targets).some(entries => Object.keys(entries).length), 'at least one target is required');
	for (const [label, target] of Object.entries(text)) require(selector(target), `${label} needs a CSS selector`);
	for (const [label, target] of Object.entries(boxes)) {
		require(object(target) && selector(target.selector) && Array.isArray(target.checks) &&
			target.checks.length > 0 && target.checks.every(check => ['top', 'height'].includes(check)),
			`${label} needs a selector and checks containing top and/or height`);
	}
	for (const [label, target] of Object.entries(dividers)) {
		require(object(target) && selector(target.selector) && ['top', 'bottom'].includes(target.edge) &&
			(target.paint === undefined || ['border', 'border-or-inset'].includes(target.paint)),
			`${label} needs a selector and a top or bottom edge with optional border or border-or-inset paint`);
	}
	for (const [label, members] of Object.entries(peers)) {
		require(Array.isArray(members) && members.length >= 2 && members.every(member =>
			object(member) && selector(member.selector) && positiveInteger(member.line)),
			`${label} needs at least two peers with selectors and 1-based line numbers`);
	}
	require(object(state) && Object.keys(state).every(key => ['openDetails', 'waitFor'].includes(key)) &&
		Array.isArray(state.openDetails ?? []) && (state.openDetails ?? []).every(selector) &&
		(state.waitFor === undefined || selector(state.waitFor)),
		'state may specify openDetails selectors and one waitFor selector');
	return { ...targets, pitch, phase, tolerance, viewports, state };
}

export function score({ pitch, phase, tolerance }, measurement) {
	if (measurement.reason) return { ...measurement, status: 'unsupported' };
	const { value, kind, check, reference } = measurement;
	const origin = check === 'height' ? 0 : phase;
	const expected = kind === 'peer' ? reference.y : origin + Math.round((value - origin) / pitch) * pitch;
	const drift = value - expected;
	return { ...measurement, expected, drift, status: Math.abs(drift) <= tolerance ? 'pass' : 'fail' };
}

async function measureViewport(url, config, viewport) {
	const browser = await chromium.launch({ executablePath: process.env.BASELINE_AUDIT_CHROMIUM });
	try {
		const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
		return await measureContext(context, url, config, viewport);
	} finally {
		await browser.close();
	}
}

async function measureContext(context, url, config, viewport) {
	try {
		await context.route('**/*', async route => {
			const request = route.request();
			if (!['GET', 'HEAD'].includes(request.method()) || new URL(request.url()).origin !== url.origin) {
				await route.abort();
				return;
			}
			// Intercept redirects too. A continued route can follow a cross-origin redirect.
			// A request can fail or be canceled as the viewport closes.
			const response = await route.fetch({ maxRedirects: 0, timeout: 15_000 }).catch(() => null);
			if (!response || (response.status() >= 300 && response.status() < 400 && response.headers().location)) {
				await route.abort();
			} else {
				await route.fulfill({ response });
			}
		});
		await context.routeWebSocket('**/*', socket => socket.close());
		const page = await context.newPage();
		const navigation = await page.goto(url.href, { waitUntil: 'load', timeout: 20_000 });
		if (!navigation.ok()) throw new Error(`Document request returned HTTP ${navigation.status()}`);
		for (const selector of config.state.openDetails ?? []) {
			await page.locator(selector).evaluateAll(openDetails, selector);
		}
		if (config.state.waitFor) await page.locator(config.state.waitFor).first().waitFor({ timeout: 10_000 });
		await page.waitForFunction(waitForFonts, null, { timeout: 15_000 });
		const { text, boxes, dividers, peers } = config;
		const measurements = await page.evaluate(measurePage, { text, boxes, dividers, peers });
		return { viewport, measurements: measurements.map(measurement => score(config, measurement)) };
	} finally {
		await context.close();
	}
}

export async function runAudit(rawUrl, rawConfig) {
	const url = new URL(rawUrl);
	if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
		throw new Error('URL must use HTTP or HTTPS without embedded credentials');
	}
	const config = validateConfig(rawConfig);
	const runs = [];
	for (const viewport of config.viewports) runs.push(await measureViewport(url, config, viewport));
	const totals = { pass: 0, fail: 0, unsupported: 0 };
	for (const run of runs) for (const { status } of run.measurements) totals[status]++;
	const { pitch, phase, tolerance } = config;
	return { url: url.href, pitch, phase, tolerance, totals, runs };
}

export function formatReport(report) {
	const { url, pitch, phase, tolerance, totals, runs } = report;
	const lines = [`Baseline audit for ${url}`, `Pitch ${pitch}px, document phase ${phase}px, tolerance ±${tolerance}px`];
	for (const { viewport, measurements } of runs) {
		lines.push(`${viewport.width}×${viewport.height}`);
		for (const result of measurements) {
			if (result.status === 'pass') continue;
			const { status, label, selector, match, kind, line, edge, check, value, expected, drift, reference, reason } = result;
			const target = [label, selector && `(${selector})`, match && `match ${match}`, kind,
				line && `line ${line}`, check ?? edge].filter(Boolean).join(' ');
			const detail = reason ?? `${value.toFixed(3)}px, expected ${expected.toFixed(3)}px, drift ${drift >= 0 ? '+' : ''}${drift.toFixed(3)}px`;
			lines.push(`  ${status.toUpperCase()} ${target} — ${detail}${reference ? ` vs ${reference.selector} line ${reference.line}` : ''}`);
		}
	}
	lines.push(`${totals.pass} passed, ${totals.fail} drifted, ${totals.unsupported} unsupported.`);
	return lines.join('\n');
}
