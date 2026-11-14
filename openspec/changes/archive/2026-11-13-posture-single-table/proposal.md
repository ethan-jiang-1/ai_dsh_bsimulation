# Proposal: posture-single-table

## Why

A v11 frame can carry two `## Run posture` tables. `parsePosture` reads only the
first, so a second table with illegal values (`family: platform`,
`evidence: magic`, `output: slide_deck`) does not turn the `frame` gate red:
`bsim check --gate frame` returns `{ok:true, errors:[]}`. Observed defect:
[`BUG-019-posture-duplicate-table-ignored`](../../../../_backlog/_archive/bugs/BUG-019-posture-duplicate-table-ignored.md)
(P2). A hand-edited or concatenated frame can therefore carry two contradictory
postures, and `CURRENT.md` silently shows the first.

## What Changes

- `parsePosture` rejects a frame with more than one `## Run posture` heading
  (`## Run posture appears more than once`); the gate goes red and the compass
  shows `posture: none`.
- One table keeps the existing behavior: required fields, enums, sources,
  `derived` note.
- Tests cover one valid table, two tables (second valid or invalid), and the
  compass line.
- 明确不做：parsing multiple tables and choosing one; a new posture file; a
  state field.

## Capabilities

### New Capabilities

- none: `run-protocol` already owns the v11 frame/posture contract.

### Modified Capabilities

- `run-protocol`: `A v11 run declares a run posture` requires exactly one
  `## Run posture` table and names the duplicate-table refusal.

## Impact

- Owner files: `src/lib/posture.mjs`,
  `tests/lib/gates/frame-binding.test.mjs`,
  `tests/lib/state/navigation.test.mjs`.
- Compatibility: a valid one-table frame is unchanged; a v10 run is unchanged;
  only a frame with a second table that was previously silently ignored now
  fails. That is the intended tightening of an already-required shape.
- Acceptance: targeted tests + `pnpm test` / `pnpm verify:fast`; the existing
  missing/unknown/derived-note cases stay red/green as before.

## Decomposition

- source_issue: `BUG-019-posture-duplicate-table-ignored`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one shape rule in one parser/gate.
- not_split_because: parser and compass both consume `parsePosture`; a second
  parser would be the same rule twice.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-protocol` (frame posture)
- seam: gate
- bounded question: What makes a posture table "the" table for a v11 run?
- adjacent contracts: `CURRENT.md` posture summary; the H0 frame template.
- evidence seam: frame-gate tests on a real v11 fixture; compass test.
- not in scope: multiple posture versions; migrating v10; content catalogs.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/lib/posture.mjs`
- discovery entry: `frame` gate / `CURRENT.md`
- earliest capture layer: the H0 frame
