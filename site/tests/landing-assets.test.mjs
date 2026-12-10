import assert from 'node:assert/strict';
import test from 'node:test';
import { renderLandingAssets } from '../scripts/landing-assets.mjs';

const template = '<link href="./assets/<!-- STYLE_ENTRY -->"><script src="./assets/<!-- SCRIPT_ENTRY -->"></script><!-- HERO_ART -->';
const script = 'dist/assets/main-SCRIPT.js';

test('HTML gets matching revisioned entry URLs and inline art without rewriting SVG text', () => {
	const outputs = {
		'dist/assets/chunk-123.js': {},
		[script]: { entryPoint: 'src/main.ts', cssBundle: 'dist/assets/main-STYLE.css' },
	};
	const result = renderLandingAssets(template, ' <svg aria-hidden="true"><title>$&</title></svg> ', outputs);
	assert.equal(result,
		'<link href="./assets/main-STYLE.css"><script src="./assets/main-SCRIPT.js"></script><svg aria-hidden="true"><title>$&</title></svg>');
});

test('missing entry files fail the build instead of producing broken HTML', () => {
	for (const outputs of [{}, { [script]: { entryPoint: 'src/main.ts' } }]) {
		assert.throws(() => renderLandingAssets(template, '', outputs), /matching stylesheet/);
	}
});
