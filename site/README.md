# Neuralese N3 landing page

[Open the live demo](https://ianleon.github.io/neuralese-n3/). This directory
builds the static site. It does not install or change the
[skill package](../skills/neuralese-n3/). Every agent, event, scope and evidence reference in the trace is
invented. There is no analytics, upload, log capture or service integration.
ForceGraph and the optional Three.js hero are bundled locally from the exact lockfile.
The hero shows its SVG fallback without JavaScript, with reduced motion or
when WebGL is unavailable.

## Preview locally

From this directory with Node 26, npm and Python 3:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/`. The output is `dist/`, with relative assets
that also work under a repository subpath. Add `?grid=1` to the page URL to show
a red 30 CSS pixel baseline guide. Remove the query to hide the guide.
The grid has a fixed 30 CSS pixel step from document y = 0, including at
larger text sizes. CSS Grid shares first baselines across paired text.
`data-rhythm` marks a text block or a shared row, `data-line` marks the peers
inside a shared row, and `data-box` marks structural boxes for the browser
audit. The baseline adapter measures natural font metrics, adds in-flow
padding, and recalibrates after font, size, and content changes. It does not
run in either renderer's animation loop. Canvas lettering, pointer-following
graph tooltips, and decorative artwork are not tied to document baselines.

Use `data-face` for a painted surface inside a calibrated row, such as a
button, selection highlight, or code well. The surface is trimmed independently of its
structural row to balance visible space above and below the text. Neither the
baseline nor the row height, click area, or focus ring moves. The install
actions use a 60px minimum row, and a wrapped command adds 30px per line.
Track fractions set optical insets and icon gaps. Structural rules such as the
inspector and map dividers still run to the full track boundary.

The hero section rounds the viewport height up to the next 30px track,
independently of the masthead. On a height-only resize, the text briefly
glides between guide lines, then lands on the grid. Reduced motion skips
the glide. The setup details below the hero include the CLI prerequisite, first-use
prompt and manual ZIP. Expanding the manual instructions grows that section
by whole tracks without resizing the hero or moving keyboard focus.

The list and message cards are
native HTML and render without JavaScript. With JavaScript, choosing an agent
opens its first outgoing handoff, or its first incoming one if it has no
outgoing handoffs. Choosing a directed edge opens that exact event.

The wire parser follows the [skill spec](../skills/neuralese-n3/SKILL.md) and keeps raw values as written.
The demo's separate event envelope uses lowercase identifiers and UTC
timestamps to seconds. A valid message is not proof of authorization or a
verified reference.

For browser checks, install Playwright's Chromium shell and run:

```sh
npx playwright install chromium --only-shell
npm run test:browser
```

Optional `N3_PREVIEW_URL` points the browser tests at an already running
preview (include the trailing slash). Optional `N3_SOFTWARE_WEBGL=1` uses
SwiftShader for the WebGL tests. Optional `N3_HERO_CAPTURES` saves the two
animated hero captures to an absolute directory. `N3_SCREENSHOTS` is an absolute
directory outside the checkout where the browser tests save desktop and
mobile captures.

If the local browser requires `N3_HEADLESS_SINGLE_PROCESS=1`, run each case
separately with `npm run test:browser -- --grep '<case name>'`. Chromium in
single-process mode may not survive closing and reopening a browser context.

## GitHub Pages

The site is served from the root of the `gh-pages` branch with `.nojekyll`.
The source stays on `main`.

Build and test the intended source revision. Review `dist/` and retain the
license notices for bundled dependencies alongside the generated assets.
Keep existing hashed assets on `gh-pages` so older cached pages can still load.
Publish only the resulting static files and notices to `gh-pages`. Do not
publish the checkout, source maps, test artifacts, or local dependencies.
After GitHub Pages deploys, run the browser checks against the live URL with
`N3_PREVIEW_URL=https://ianleon.github.io/neuralese-n3/`.

[GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages)
