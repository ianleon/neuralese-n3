# Neuralese N3 repository guide

The installable Codex skill lives in `skills/neuralese-n3/`. Treat its
[SKILL.md](skills/neuralese-n3/SKILL.md) as the authoritative wire spec and keep
the Pages demo in its own directory.

- `skills/neuralese-n3/` holds the wire spec and Codex invocation metadata.
- `site/index.html` and `site/src/hero.css` lay out the landing hero. The setup
  details live in the first editorial section below it.
- `site/hero.svg` is the static fallback. `site/src/hero-motion.ts` starts and pauses the optional Three.js scene in `site/src/hero/`. The scene uses the fictional orbit and symbol paths in `orbits.ts`.
- `site/src/n3.ts` validates the wire and joins it to a separate event envelope.
- `site/src/trace.ts` contains only fictional examples.
- `site/scripts/` renders native HTML and bundles local browser assets.
- `site/src/main.ts` coordinates list and inspector selection.
- `site/src/baseline-layout.ts` calibrates the CSS rhythm using in-flow baseline probes. After calibration, `site/src/hero-center.ts` measures the text block for the hero grid and animates height-only row changes.
- `site/src/main.css` defines the 30px structural grid and the nested `data-face` paint layer for controls and code wells.
- `site/src/copy-command.ts` handles install command copying and manual selection.
- `site/scripts/figures.mjs` counts bytes in the fictional figures comparison.
- `site/src/figures-reveal.ts` enables the optional once-visible figures animation.
- `site/src/graph.ts` provides the optional ForceGraph view.
- `site/tests/` covers parsing and browser behavior.

```mermaid
flowchart LR
    Spec[Root skill spec] --> Parser[Wire parser]
    Trace[Fictional envelope and payload] --> Parser
    Parser --> HTML[Build-time HTML inspector and list]
    Parser --> Graph[Browser graph]
    Graph <--> Selection[Inspector selection]
    HTML <--> Selection
    Orbits[Fictional relay paths] --> Scene[Optional Three.js hero]
    Motion[Visibility and motion preferences] --> Scene
```

Run the parser tests, type check, build, and browser tests in
[site/](site/README.md). Never add actual handoffs to this demo. Compare changes
to the authoritative spec before altering validation. Review deployment
separately from preview work.

## Skill release

Validate discovery with `gh skill publish skills --dry-run`. The GitHub CLI
installs from the tagged source tree. The manual ZIP contains only the skill
folder, with fixed timestamps for repeat builds. From the repository root, use Git
with support for `git archive --mtime`:

```sh
git archive --format=zip --mtime=2000-01-01T00:00:00Z \
  --prefix=neuralese-n3/ v1.0.0:skills/neuralese-n3 > neuralese-n3.zip
shasum -a 256 neuralese-n3.zip > neuralese-n3.zip.sha256
```

Update the pinned tag and release links in the README, site, and browser tests
together for a new release. Verify the published install from a disposable Git
project before deploying Pages.

Keep each function focused on one job and group code by responsibility. Follow
the repository’s EditorConfig rules. Check official package releases before
changing dependencies and keep the lockfile exact. Test in disposable local
resources with no credentials or live data. Run checks incrementally, cover
new logic with focused unit tests, and exercise user flows in the browser.
