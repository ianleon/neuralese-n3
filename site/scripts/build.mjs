import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { renderPage } from './markup.mjs';
import { renderLandingAssets } from './landing-assets.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
const [template, artwork, { metafile }] = await Promise.all([
	readFile('index.html', 'utf8'),
	readFile('hero.svg', 'utf8'),
	build({
		entryPoints: ['src/main.ts'],
		entryNames: '[name]-[hash]',
		outdir: 'dist/assets',
		bundle: true,
		splitting: true,
		format: 'esm',
		minify: true,
		target: ['es2022'],
		legalComments: 'linked',
		metafile: true,
	}),
]);

await Promise.all([
	writeFile('dist/index.html', renderPage(renderLandingAssets(template, artwork, metafile.outputs))),
	copyFile('mark.svg', 'dist/mark.svg'),
	copyFile('node_modules/three/LICENSE', 'dist/assets/THREE-THIRD-PARTY-NOTICE.txt'),
	writeFile('dist/.nojekyll', ''),
]);
