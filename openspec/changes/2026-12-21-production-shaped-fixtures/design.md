# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate/command arrays); no new rejected route.

## Goals / Non-Goals

- Goal: give tests a shared producer-shaped DSH v4 session-event builder plus a golden/counterexample pair so the BUG-844 object-arguments fake shape cannot return.
- Non-Goal: no runtime change, no rewrite of all `tool/call` literals, no ingest/archive binary golden work this round.

## Decisions

- `toolCallEvent` takes structured `args` and serializes `data.arguments` with `JSON.stringify`; `writeSessionEvents` writes JSONL, `readSessionEvents` reads it back, and `producerShapeErrors` defines the producer-shaped check (a JSON object string).
- The golden is copied verbatim from the authored `snapshots/session/lead-bsim-init/session.v4.jsonl` (session + tool/call lines); the counterexample is the same call with object arguments — the pre-844 shape.
- Rewrite the BUG-844 PEV regression through the builder only; leave other tool/call literals alone (no drive-by rewrite).
- Put the shape test in `tests/lib/evidence/session-log.spec.ts` (no new suite, no suite-map churn).

## Alternatives

- Add another unit test with a hand-written object literal: rejected; that is exactly the fake shape the research names.
- Rewrite all 72 `tool/call` literals: rejected; wide churn for this round, the builder is now the default for new tests.
- Promote to openspec/rejected/: no (test-asset local rule; no durable rejected route)

## Risks / Trade-offs

- The builder is opt-in: existing object-arguments literals remain outside this change's scope; docs say new fixtures must use the builder.
- The golden is an authored replay snapshot (`{{session:1}}` placeholders), not a raw model recording; its `data.arguments` field matches the v4 producer shape.

## Migration Plan

- none
