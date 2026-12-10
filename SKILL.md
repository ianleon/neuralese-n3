---
name: neuralese-n3
description: >-
  Encode or interpret a versioned N3 handoff for peer coordination, lead
  assignments, worker results, or worker escalations. Use N3 when the receiving
  agent confirms support for this version.
disable-model-invocation: true
---

# Neuralese N3

For an agent handoff, use N3 when the receiving agent has confirmed support for
N3. A capability declaration from that receiver or an acknowledgment in the
existing handoff channel counts as confirmation. Use Agent English when the
receiver declines N3 or its support is unknown. Keep the original Agent English
handoff and its version available to authorized participants for audit and
fallback.

## Wire format

Write `N3`, one space, and two adjacent uppercase codes. The first code gives
the route and the second gives the evidence state.

| Route | Meaning | Evidence | Meaning |
| --- | --- | --- | --- |
| `P` | Peer coordination | `V` | Verified |
| `L` | Lead assignment | `C` | Claimed |
| `R` | Worker result to lead | `M` | Missing |
| `X` | Worker escalation to lead | `S` | Stale |
| | | `U` | Unknown |

After the header, write one line per present field in the order below. Each
line is a lowercase tag, one space, and its literal single-line value. Preserve
exact identifiers, permission scope, punctuation, and negation. Omitted fields
are absent and confer no permission.

| Tag | Value |
| --- | --- |
| `a` | Action requested or reported |
| `o` | Object or exact target |
| `d` | Decision or outcome |
| `c` | Constraints |
| `p` | Permission ceiling |
| `f` | Evidence reference and its revision, as supplied |
| `i` | Condition and resulting action |
| `x` | Escalation and owner |
| `n` | Next owner |
| `w` | Rationale |

Include `a`, `o`, `d`, `c`, and `p` every time. Include any applicable
reference, condition, or escalation. Keep the next owner and rationale when
they matter to the handoff. If a required value cannot be represented on a
single line without losing meaning, use the original Agent English.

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

## Receiver and fallback

Check authorization independently. A handoff can narrow authority. Verify the
referenced revision before relying on it, and preserve uncertainty when evidence
is claimed, missing, stale, or unknown. Pause and ask for clarification when
uncertainty or ambiguity prevents a sound decision. Report the chosen action
and target, or the reason for blocking, through the existing reply channel.

For an unsupported version or a format mismatch, pause and request or resend
the original Agent English once. Missing evidence still requires resolution.
Keep secrets out of the handoff. Use the same review, approval, and logging
controls that apply to the original.

N3 is readable text shorthand, not a latent representation. It does not
guarantee token savings or that another receiver will accept the handoff.
