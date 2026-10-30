# Proposal: run-gates-2

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. This relocation carried log-only publish evidence; D76 made publish
> log-first with a receipt fallback. The failure-ledger and trace-gate move
> survives. See [STATUS.md](../STATUS.md).

## Why

`run-gates` now owns the first three gate requirements. The failure ledger, the
trace gate, and the publish evidence are the same contract and still live in
`run-protocol`, so a reader has to know both capabilities to answer "what does a
failed check do?".

## What Changes

- Move three more requirements to `run-gates`: `A failed standalone check is audited`, `The trace gate requires a completed turn with provable provenance`, `Publishing requires a present record`.
- Remove them from `run-protocol` with a Reason and a Migration pointer; text and
  scenarios unchanged.
- Move their `docs/spec-trace.md` rows to `run-gates`.
- 明确不做：no behavior change, no CLI change, no HITL/state move, no test change.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: three more gate requirements.
- `run-protocol`: the same three leave.

## Impact

- Owner files: `openspec/specs/run-gates/spec.md`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`.
- Compatibility: behavior unchanged; every gate and test stays as it is.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; the three
  requirements exist only under `run-gates`.

## Decomposition

- source_issue: `run-gates`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: three moves = three REMOVED plus three ADDED blocks, the D54
  envelope maximum.
- not_split_because: same capability contract; this batch finishes the failure
  and publish story.
- landing_order: 2 of 3, after `run-gates-1`.

## Change Focus

- primary owner: `run-gates`
- seam: gate
- bounded question: does the failure ledger and publish evidence have one owner
  without behavior change? yes: verbatim move.
- adjacent contracts: `run-protocol` (phases/state), `legacy-runs` (untouched)
- evidence seam: existing check/publish tests and the spec trace
- not in scope: behavior, CLI, HITL, state
- triggered policies: none: no protected surface touched

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-gates/spec.md`
- discovery entry: the Step 2 capability table and the spec trace
- earliest capture layer: `docs/spec-trace.md` plus the existing gate tests
