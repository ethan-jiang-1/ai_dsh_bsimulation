# Proposal: session-trace-freeze

## Why

A run bundle stores only a pointer (`state.json#session_id`) to its execution
evidence, which lives in the DSH home. The home is not part of the delivery: it is
cleared, replaced, or reinstalled, and when that happens a delivered run can no
longer say what happened. In this repository that is not hypothetical — a sweep
measured every linked run failing to resolve its log after one home reset, which
left the derived `TRACE.md` as the only residue, undated as to its content.

The rejection is copying the raw log (large, private, and the design says the run
does not own it). The cheap version of the same idea is to freeze the projection
the run already computes.

## What Changes

- A run freezes its execution projection into `logs/session-summary.json` when it
  advances to `closed`, while the log is still readable.
- `bsim trace` falls back to that frozen record when the log is unreachable,
  labelling the time it was taken and the log it came from.
- A readable log still wins; the frozen record is never consulted in that case.

- 明确不做：不复制原始 session log；不改变 `check --gate trace` 的判定（它证的是 live link，
  冻结摘要不能替代）；不支持从冻结摘要重放 `--events`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: a closed run keeps a frozen trace summary and `bsim trace` falls
  back to it.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/trace.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- Compatibility: additive — an existing run without a summary behaves exactly as
  before; a v7..v10 bundle gains one file at close.
- Acceptance: the frozen record is written only when a log was readable; removing
  the home after close still leaves `bsim trace` able to report.

## Decomposition

- source_issue: `2026-11-03-session-log-retention`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one observable behavior on one capability
- not_split_because: freezing without a reader would be dead data, and a reader
  without a writer would be a branch that never fires
- landing_order: session-trace-freeze

## Change Focus

- primary owner: `run-protocol` (the trace/session-log contract)
- seam: protocol
- bounded question: does a closed run still answer after its home is gone?
- adjacent contracts: `70-feedback-and-traces` (explains it), `run-protocol` gate
- evidence seam: `tests/lib/evidence/trace.test.mjs`
- not in scope: replaying events from a frozen summary; changing the trace gate
- triggered policies: none

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and a `decision_id: D<n>` that resolves in docs/decisions.md. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `docs/design/70-feedback-and-traces.md` (the artifact table)
- earliest capture layer: `bsim advance --to closed`, where the projection is frozen
