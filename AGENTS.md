# Neuralese N3 repository guide

The root is an installable Codex skill. Treat [SKILL.md](SKILL.md) as the
authoritative wire spec and keep the Pages demo in its own directory.

- `SKILL.md` defines valid N3 and the receiver's obligations.
- `agents/openai.yaml` declares invocation policy.
- `site/src/n3.ts` validates the wire and joins it to a separate event envelope.
- `site/src/trace.ts` contains only fictional examples.
- `site/scripts/` renders native HTML and bundles local browser assets.
- `site/src/main.ts` coordinates list and inspector selection.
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
```

Run the parser tests, type check, build, and browser tests in
[site/](site/README.md). Never add actual handoffs to this demo. Compare changes
to the authoritative spec before altering validation. Review deployment
separately from preview work.

Keep each function focused on one job and group code by responsibility. Follow
the repository’s EditorConfig rules. Check official package releases before
changing dependencies and keep the lockfile exact. Test in disposable local
resources with no credentials or live data. Run checks incrementally, cover
new logic with focused unit tests, and exercise user flows in the browser.
