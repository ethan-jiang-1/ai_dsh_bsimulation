# Proposal: run-gates-3

## Why

Two phase-acceptance gates still live in `run-protocol`: the candidate plan gate
at `validated` and the decision-brief gate at the current schema. Batch 1 and 2
built `run-gates`; this batch finishes the move and closes the card.

## What Changes

- Move the last two gate requirements to `run-gates`: `The current validated phase requires the candidate plan gate`, `A case at the current schema requires the decision brief`.
- Remove them from `run-protocol` with a Reason and a Migration pointer.
- Move their `docs/spec-trace.md` rows; close `run-gates` after archive.
- 明确不做：no behavior change, no CLI change, no HITL/state move, no test change.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: the last two gate requirements.
- `run-protocol`: the same two leave, leaving phases, state, and the writer.

## Impact

- Owner files: `openspec/specs/run-gates/spec.md`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`.
- Compatibility: behavior unchanged; every gate and test stays as it is.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; the two
  requirements exist only under `run-gates`; `run-protocol` no longer carries a
  gate rule.

## Decomposition

- source_issue: `run-gates`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: two moves = four blocks; the final batch of the capability.
- not_split_because: same contract; the card closes only when both gates move.
- landing_order: 3 of 3, after `run-gates-2`.

## Change Focus

- primary owner: `run-gates`
- seam: gate
- bounded question: after this batch, can a reader find every gate in one
  capability? yes; `run-protocol` is left with phase/state/writer.
- adjacent contracts: `run-protocol`, `candidate-plan` (owns the plan artifact),
  `decision-brief` (owns the brief artifact)
- evidence seam: the existing plan/brief gates and the spec trace
- not in scope: behavior, CLI, artifact schemas, HITL, state
- triggered policies: none: no protected surface touched

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-gates/spec.md`
- discovery entry: the Step 2 capability table and the spec trace
- earliest capture layer: `docs/spec-trace.md` plus the existing gate tests
