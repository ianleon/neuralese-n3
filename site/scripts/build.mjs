import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { renderPage } from './markup.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await Promise.all([
	writeFile('dist/index.html', renderPage(await readFile('index.html', 'utf8'))),
	copyFile('mark.svg', 'dist/mark.svg'),
	writeFile('dist/.nojekyll', ''),
	build({
		entryPoints: ['src/main.ts'],
		outdir: 'dist/assets',
		bundle: true,
		splitting: true,
		format: 'esm',
		minify: true,
		target: ['es2022'],
		legalComments: 'linked',
	}),
]);
