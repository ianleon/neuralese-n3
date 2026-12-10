const agentEnglish = 'Verified result to lead: Checked the café sign mockup at 320 px (layout@2). Fits, simulator only. Review only, do not publish. Bench reviews next.';
const n3 = `N3 RV
a checked fit
o café sign mockup
d fits at 320 px
c simulator only
p review only, do not publish
f layout@2
n Bench reviews next`;

function utf8Bytes(text) {
	return new TextEncoder().encode(text).length;
}

export function renderFigures(template, escape) {
	return template
		.replaceAll('<!-- ENGLISH_BYTES -->', String(utf8Bytes(agentEnglish)))
		.replaceAll('<!-- N3_BYTES -->', String(utf8Bytes(n3)))
		.replace('<!-- ENGLISH_EXAMPLE -->', () => escape(agentEnglish))
		.replace('<!-- N3_EXAMPLE -->', () => escape(n3));
}
