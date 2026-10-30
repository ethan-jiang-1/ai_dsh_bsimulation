# Proposal: run-protocol-slim-brief

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. “New runs are v9” is an era fact; the current schema is v10. The
> current-only brief requirement survives. See [STATUS.md](../STATUS.md).

## Why

The last mixed requirement is the v9 decision brief. The current behavior is
the v9 `assessment/DECISION.json` and `## Decision brief` gate. The
compatibility behavior is the v7 19-file structure gate and the v8 structure
set and twelve-section FINAL. This change moves the current v9 contract to a
current-only name and the three compatibility clauses to `legacy-runs`.

## What Changes

- REMOVE the old mixed requirement `A v9 case requires the decision brief` with
  Reason/Migration.
- ADD current-only requirement `A case at the current schema requires the
  decision brief`: the v9 brief at the same phase set as ASSESSMENT, the v9
  final gate section, and `run_schema_version: 9` for new runs; the two v9
  scenarios are unchanged; the v8 scenario moves out.
- ADD to `legacy-runs`: `A v7 case keeps the 19-file structure gate`,
  `A v8 case keeps its pre-v9 structure set`, and
  `A v8 case keeps its pre-v9 FINAL`.
- 明确不做：不改 v9 行为；不搬 state/gates（已归档）；不迁移历史 run；不动
  `vendor/dsh`。

## Capabilities

### New Capabilities

- none: both capabilities already exist.

### Modified Capabilities

- `run-protocol`: replace the mixed v9 brief requirement with a current-only
  name.
- `legacy-runs`: add the three v7/v8 compatibility requirements.

## Impact

- Owner files: `openspec/specs/run-protocol/spec.md`,
  `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`, the
  `run-protocol-slim` card.
- Compatibility: current v9 behavior is unchanged; v7/v8 compatibility moves to
  `legacy-runs`; one requirement name changes and the spec-trace rows follow.
- Acceptance: `openspec validate run-protocol-slim-brief --strict`,
  `pnpm openspec:check`, `pnpm test`, and `pnpm verify` green; one spec-trace row
  per requirement; `run-protocol` has no v7/v8/legacy clause.

## Decomposition

- source_issue: `run-protocol-slim`
- change_count: 3
- why_this_many: the envelope is 4 added/modified; this change is 1 current ADDED + 3 legacy ADDED = 4; the state and gates pairs are archived
- not_split_because: all three changes share the same target and the same two capabilities; splitting the three v7/v8 compatibility requirements would make a change factory
- landing_order: state (archived) → gates (archived) → brief (this change)

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md`
- seam: protocol
- bounded question: can the v9 current requirement stay verbatim under a current-only name while the v7/v8 structure and FINAL compatibility moves to `legacy-runs`?
- adjacent contracts: `docs/spec-trace.md`, the `run-protocol-slim` card, `legacy-runs`, the brief/on-demand tests
- evidence seam: the v9 brief test, the v7/v8 structure tests, the v8 FINAL test, `pnpm test`
- not in scope: any code change, historical runs, run-gates/case-artifacts
- triggered policies: none: repo documentation/spec move; no admission policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 capability table
- earliest capture layer: `openspec validate --strict` and the `spec-trace` guard
