#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { formatReport, runAudit } from './baseline-audit/audit.mjs';

const usage = 'Usage: node scripts/baseline-audit.mjs <http(s)-url> <config.json> [--json]';

try {
	const [url, config, mode, ...extra] = process.argv.slice(2);
	if (url === '--help' && config === undefined) {
		console.log(usage);
	} else {
		if (!url || !config || (mode !== undefined && mode !== '--json') || extra.length) throw new Error(usage);
		const report = await runAudit(url, JSON.parse(await readFile(config, 'utf8')));
		console.log(mode === '--json' ? JSON.stringify(report, null, 2) : formatReport(report));
		if (report.totals.fail || report.totals.unsupported) process.exitCode = 1;
	}
} catch (error) {
	console.error(error.message);
	process.exitCode = 2;
}
