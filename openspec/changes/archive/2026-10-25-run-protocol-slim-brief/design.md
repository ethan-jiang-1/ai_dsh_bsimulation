# Design

## Context

The v9 decision-brief requirement carries three compatibility clauses: the v7
19-file structure gate, the v8 structure set, and the v8 twelve-section FINAL.
The current v9 behavior is the `assessment/DECISION.json` requirement at the
ASSESSMENT phase set and the `## Decision brief` final section. OpenSpec rejects
dropping a scenario via MODIFIED and rejects REMOVED + ADDED of the same name,
so the current requirement moves to a current-only name.

## Goals / Non-Goals

- Goal: keep the current v9 text and scenarios under a current-only name.
- Goal: move the three v7/v8 compatibility clauses to `legacy-runs` with their
  existing tests.
- Non-goal: changing the v9 gate or the `bsim brief` command.
- Non-goal: the run-gates/case-artifacts cards.

## Decisions

1. **REMOVED old + ADDED current under a new name.** `A v9 case requires the
   decision brief` becomes `A case at the current schema requires the decision
   brief`; the old block is REMOVED with Reason/Migration. The current v9 text
   and two scenarios stay; the v8 scenario moves out.
2. **Three compatibility requirements.** v7 19-file structure, v8 structure set,
   and v8 twelve-section FINAL each get one `legacy-runs` requirement with the
   existing test as proof:
   - `tests/lib/on-demand.test.mjs :: the v7 structure gate keeps the 19-file list`
   - `tests/lib/on-demand.test.mjs :: a v8 run keeps its structure gate without the brief`
   - `tests/lib/brief.test.mjs :: a v8 FINAL keeps the twelve-section list and needs no region`
3. **No test change.** The v9 requirement keeps
   `tests/lib/brief.test.mjs :: structure requires the brief at simulated for v9`.
4. **The card closes after archive.** All three slim changes are then archived
   and `run-protocol` has no v7/v8/legacy clause.

## Alternatives

- **Keep the v7/v8 clauses in the v9 current requirement.** Rejected: that is
  the mixed-requirement problem.
- **One compatibility requirement for all three v7/v8 clauses.** Rejected: one
  narrow test would represent three different contracts.
- **Split the v9 pair again.** Rejected: 1 current + 3 legacy is exactly the
  4 added/modified envelope; another change would make a change factory.

## Risks / Trade-offs

- **The v9 requirement name changes.** Mitigation: the current text/scenarios
  and the v9 test stay; the spec-trace row follows.
- **The three compatibility requirements rely on existing tests.** Mitigation:
  each names one existing assertion; no behavior changes.
- **The card can close with the v7/v8 compatibility requirements only in
  `legacy-runs`.** Mitigation: the card acceptance checks `run-protocol` has no
  v7/v8/legacy and `legacy-runs` names all three.

## Migration Plan

1. Open/land the REMOVED/ADDED deltas.
2. Archive; `run-protocol` has 37 requirements with no v7/v8/legacy;
   `legacy-runs` has 12.
3. Rename the v9 spec-trace row; add the three legacy rows; regenerate the index.
4. Flip/close the `run-protocol-slim` card and record the trigger scan.
