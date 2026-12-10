# Measured baseline audit

Run from `site/` with Node and the repository's Playwright development
dependency. The command does not build, change, or deploy the target site.

```sh
node scripts/baseline-audit.mjs 'https://ianleon.github.io/neuralese-n3/?grid=1' scripts/baseline-audit/n3.json
node scripts/baseline-audit.mjs 'http://127.0.0.1:4173/?grid=1' scripts/baseline-audit/n3.json --json > baseline-report.json
node --test scripts/baseline-audit/self-test.mjs
```

If the pinned Chromium shell is not installed, use
`npx playwright install chromium --only-shell` or point
`BASELINE_AUDIT_CHROMIUM` at an existing compatible Chromium executable.
The red guide is optional. The tool does not read the overlay or infer values
from its CSS. To reuse it, copy the entry script and the two modules
(`audit.mjs` and `measure.mjs`) into a project with `@playwright/test` and
supply a new JSON profile.

## Profile

Use [the N3 profile](n3.json) as an example of a 30px grid with phase 0.
Omit unused check groups.

| Key | What to supply |
| --- | --- |
| `pitch`, `phase`, `tolerance` | CSS px. Defaults are 22, 0, and ±0.5. Grid lines are at `phase + n × pitch`. |
| `viewports` | One or more `{ "width": 1440, "height": 1120 }` entries. Defaults to this viewport. Each run uses a fresh Chromium context with reduced motion. |
| `text` | A map from a readable label to a CSS selector. Each matched element contributes every measurable rendered text line, numbered from top to bottom. |
| `boxes` | Named `{ "selector": "...", "checks": ["top", "height"] }` entries. Top is in document coordinates. Border-box height is checked against multiples of pitch, without phase. |
| `dividers` | Named `{ "selector": "...", "edge": "bottom" }` entries for a top or bottom CSS border. With `"paint": "border-or-inset"`, also accepts an edge-aligned, unblurred inset rule with no horizontal offset or spread. Measures the rule’s outside edge in document coordinates, not its center. |
| `peers` | Named arrays of `{ "selector": "...", "line": 1 }` entries. Each selector must match once. Measures signed differences from the first member's baseline, independent of phase. |
| `state` | Optional `openDetails` array of CSS selectors and a `waitFor` CSS selector. Opens native details locally and waits for the first match to be visible. Use URL query parameters for other supported page states. |

After the page loads, the audit waits for fonts and two animation frames. It
probes rendered text with empty, zero-area, baseline-aligned inline boxes.
Ranges identify the visual lines and verify that the probes did not move
any measured glyph rectangles. The audit also verifies the target and
ancestor box bounds and removes all probes before returning. It never treats
CSS line-height, the top of a glyph rectangle, or the bottom of a block as
the actual text baseline.

Human output shows failures and unsupported targets. JSON also lists passes
and gives the actual and expected positions, signed drift, match numbers,
and viewport. Exit **0** means every check passed, **1** means drift or an
unsupported target, and **2** means an invalid invocation or an audit that
could not run.

## Limits

Use a direct local or HTTP(S) URL. The browser starts without site credentials.
The audit allows same-origin GET/HEAD loads and blocks cross-origin loads,
redirects, WebSockets, service workers, and writes. If external styles or
fonts affect the real layout, serve them from the audited origin before
interpreting the results. Reports stay local.

This is a Chromium layout check, not a pixel screenshot or a cross-browser
guarantee. Target normal horizontal HTML flow with baseline-aligned inline
descendants. Missing targets, fragmented boxes, sticky/fixed positions,
transforms, CSS zoom, vertical writing, multicolumn layout, generated text,
and probes that cannot preserve text geometry are explicit non-passes. It
does not measure empty lines, pseudo-element or SVG text, blurred, offset, or background-painted dividers, or content in frames or shadow DOM. Use a quiet page
state. The audit does not verify paint visibility through clipping or
opacity and does not freeze animations or script-driven layouts.

The self-test serves fictional HTML on disposable loopback ports. Its
passing fixture wraps across three lines. Its failing fixture leaves line
one on-grid but shifts lines two and three by +3px and +6px, increases the
border-box height by 3px, moves a divider edge by 3px, and misaligns a peer by
4px.
