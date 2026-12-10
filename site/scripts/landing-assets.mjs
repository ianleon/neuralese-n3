import { basename } from 'node:path';

export function renderLandingAssets(template, artwork, outputs) {
	const entry = Object.values(outputs).find((output) => output.entryPoint === 'src/main.ts');
	const script = Object.keys(outputs).find((path) => outputs[path] === entry);
	if (!script || !entry.cssBundle) throw new Error('Expected a JavaScript entry and its matching stylesheet.');

	return template
		.replace('<!-- STYLE_ENTRY -->', basename(entry.cssBundle))
		.replace('<!-- SCRIPT_ENTRY -->', basename(script))
		.replace('<!-- HERO_ART -->', () => artwork.trim());
}
