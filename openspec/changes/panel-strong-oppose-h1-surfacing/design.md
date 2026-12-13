# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-738 | every seat is `strong_oppose` (or `oppose` + `strong_oppose`) and `PANEL.md` surfaces no H1 option | `--gate panel` passes | `tests/lib/gates/gates.spec.ts :: checkPanel rejects unanimous strong_oppose and oppose+strong_oppose panels that omit H1 escalation options` |

## Context

- Deterministic software plane: `checkChairConsistency` (`gates/panel.ts`) reads `panel/PANEL.md` and the verdict files; it is called by `checkPanel` only.
- The bucketed early return exists to accept same-polarity unanimity (`support`+`strong_support`, `oppose`+`strong_oppose`) without demanding split-dissent wording; the H1 rule is a separate obligation from the `artifacts/expert-panel` requirement.
- Checked rejected: none new (`R-023` owns human decision routing; no route reopens).

## Goals / Non-Goals

- Goals: evaluate the H1 obligation independent of the consensus shape, with one check and one message.
- Non-Goals: changing the consensus/split rules, the dissent wording, or the option vocabulary.

## Decisions

1. **Run the H1 check immediately after bucketing and before the shape branch.** It reads only `values` and the report text, so it is order-free; placing it first makes the dependency explicit.
2. **Delete the old tail check** rather than keep two copies: one rule, one site.
3. **Update the BUG-463 unanimity fixture to state an H1 route.** That test is about bucketing, and the spec always required an option beside a `strong_oppose`; the fixture, not the rule, was incomplete. The new regression keeps the missing-option cases.

## Alternatives

- Keep the early return and add the H1 check inside it as well: rejected — the same rule would live in two branches.
- Treat unanimity as consent that waives H1: rejected — the expert-panel requirement is unconditional on `strong_oppose`.
- Promote to openspec/rejected/: no (artifacts/expert-panel already owns the H1 obligation)

## Risks / Trade-offs

- A real panel whose unanimous `strong_oppose` report omitted an H1 route now fails the gate; the remedy is to add the option, which is what the human needs anyway.
- The fixture change touches an older regression's data, not its assertion; the bucketing claim it tests is unchanged.

## Migration Plan

none: existing passing panels either have no `strong_oppose` or already state an option.

## Open Questions

none
