# Neuralese N3

Neuralese N3 is a Codex skill for writing and reading compact, versioned
handoffs between agents. It keeps the requested action, exact target, evidence
state, and permission limits visible in plain text.

[Explore the live demo](https://ianleon.github.io/neuralese-n3/) to follow a
fictional workshop trace and inspect each handoff. The demo source is in
[site/](site/).

## Install

Clone the repository into a new user skill directory. If that directory
already holds a skill, review it before replacing anything.

```sh
mkdir -p ~/.agents/skills
git clone https://github.com/ianleon/neuralese-n3.git ~/.agents/skills/neuralese-n3
```

If Codex does not list the skill, restart it. See the
[skill instructions](SKILL.md) and [Codex invocation policy](agents/openai.yaml).

## Use

In Codex, invoke `$neuralese-n3` and ask it to encode or interpret a handoff.
Send N3 only after the receiving agent confirms it supports N3. If support is
unknown or the receiver declines, use Agent English (the original plain-English
handoff). Keep that original and its version available to authorized
participants for fallback and audit.

## Example

In this fictional puzzle workshop, a worker reports that the evidence needed
to replace a routing chart is missing. `N3 XM` means worker escalation (`X`)
with missing evidence (`M`).

```text
N3 XM
a block
o puzzle routing chart
d request replacement evidence
c leave the existing chart in place
p may ask the lead only
f chart@8
i resume only after source and revision are confirmed
x lead to provide the approved replacement
n lead
w The source link resolves to an empty stub.
```

## Limitations

- N3 is readable text shorthand, not a latent model representation. Provider
  token savings and live receiver acceptance have not been established.
- A handoff can narrow permission but cannot grant it. Check authority
  independently, verify the referenced revision, and preserve uncertainty
  until missing or ambiguous evidence is resolved.
- Keep secrets out of the handoff and preserve existing review, approval, and
  logging controls. If the format is unsupported or cannot preserve meaning,
  fall back to the original Agent English.

## License

No license has been selected for Neuralese N3. No license or redistribution
permission is granted here. The demo dependencies retain their own licenses.
