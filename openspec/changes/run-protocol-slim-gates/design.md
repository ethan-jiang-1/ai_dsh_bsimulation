# Design

## Context

The validated plan gate and the research batch each carry one compatibility
sentence. The current behavior is the v7+ validated set and the v2+
approved-plan research guard; the compatibility behavior is the legacy validated
set (no `plan`) and the legacy research delegate. OpenSpec rejects dropping a
scenario via MODIFIED and rejects REMOVED + ADDED of the same name, so the
current requirements move to current-only names.

## Goals / Non-Goals

- Goal: keep the current validated/research text and scenarios, under
  current-only names, with no v7/v8/legacy clause.
- Goal: add the two compatibility requirements to `legacy-runs`.
- Goal: add one deterministic test for the legacy validated set; use the
  existing egress test for the legacy research delegate.
- Non-goal: the v9 brief pair, any runtime code change.

## Decisions

1. **REMOVED old + ADDED current under new names.** `The validated phase
   requires the candidate plan gate` becomes `The current validated phase
   requires the candidate plan gate`; `Research is one approved, frozen batch`
   becomes `Current research is one approved, frozen batch`. The old blocks are
   REMOVED with Reason/Migration; the new current blocks are ADDED.
2. **Plain current scope.** The validated current requirement says "For a
   `decision_review`" instead of "For a v7+ decision_review"; the current set is
   the supported set. The research current requirement says "A v2+ run"; v2 is
   not a compatibility clause for pre-version runs.
3. **Compatibility ADDED.** `A legacy run keeps the pre-v7 validated gate set`
   and `A legacy run delegates research` carry the removed behavior.
4. **One new test.** `tests/lib/run-record.test.mjs` gets
   `a legacy decision_review keeps the pre-v7 validated set`, using
   `phaseGates('decision_review', 'validated', null)` and version 9. The legacy
   research row uses `tests/lib/egress.test.mjs :: a legacy run delegates`.

## Alternatives

- **Keep the compatibility sentence in `run-protocol`.** Rejected: that is the
  mixed-requirement problem.
- **Use MODIFIED with the scenario dropped.** Rejected by `openspec validate`.
- **Use REMOVED + ADDED the same name.** Rejected by `openspec validate`.
- **One change for the remaining two pairs.** Rejected: the v9 pair plus this
  pair would exceed the 4 added/modified envelope.

## Risks / Trade-offs

- **The new legacy validated test may not reflect the old gate set.** Mitigation:
  assert both the legacy set (no `plan`) and the current v9 set (has `plan`).
- **Requirement names change.** Mitigation: current text/scenarios and tests
  stay; the spec-trace rows move in the archive commit.
- **The old names disappear.** Mitigation: REMOVED entries carry
  Reason/Migration to the new names.

## Migration Plan

1. Open the change; land the REMOVED/ADDED deltas and the new test.
2. Archive; the current names replace the old names and `legacy-runs` gains two
   requirements.
3. Rename the two spec-trace rows; add the two legacy rows; regenerate the index.
4. Proceed to `run-protocol-slim-brief` for the v9 pair.
