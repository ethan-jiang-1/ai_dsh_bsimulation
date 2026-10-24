# Proposal: run-protocol-slim-gates

## Why

The second pair of mixed requirements is the validated plan gate and the
research batch. The current behavior is the v7+ validated set and the v2+
approved-plan research guard; the compatibility behavior is the legacy validated
set (no `plan`) and the legacy research delegate.

OpenSpec rejects a MODIFIED block that drops a scenario, and it rejects
REMOVED + ADDED of the same requirement name. The current requirements are
therefore re-added under current-only names; the compatibility behavior moves to
`legacy-runs`.

## What Changes

- REMOVE the old mixed requirements `The validated phase requires the candidate
  plan gate` and `Research is one approved, frozen batch` with
  Reason/Migration.
- ADD current-only requirements with new names:
  `The current validated phase requires the candidate plan gate` and
  `Current research is one approved, frozen batch`; the current text/scenarios
  are unchanged except the compatibility sentence (and the v7+ qualifier becomes
  a plain decision_review scope).
- ADD to `legacy-runs`: `A legacy run keeps the pre-v7 validated gate set` and
  `A legacy run delegates research`.
- Add one deterministic test for the legacy validated gate set in
  `tests/lib/run-record.test.mjs`; the other legacy proof is the existing
  egress test.
- 明确不做：不碰 v9 brief 那一对（下一个 change）；不改 gate 行为；不迁移
  历史 run；不动 `vendor/dsh`。

## Capabilities

### New Capabilities

- none: both capabilities already exist.

### Modified Capabilities

- `run-protocol`: replace the two mixed requirements with current-only names.
- `legacy-runs`: add the two compatibility requirements.

## Impact

- Owner files: `openspec/specs/run-protocol/spec.md`,
  `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`,
  `tests/lib/run-record.test.mjs`.
- Compatibility: the current validated/research behavior is unchanged; the
  compatibility behavior moves to `legacy-runs`; two requirement names change,
  and the spec-trace rows follow.
- Acceptance: `openspec validate run-protocol-slim-gates --strict`,
  `pnpm openspec:check`, `pnpm test`, and `pnpm verify` green; one spec-trace row
  per requirement.

## Decomposition

- source_issue: `run-protocol-slim`
- change_count: 3
- why_this_many: the envelope is 4 added/modified; this pair costs 2 current ADDED + 2 legacy ADDED = 4; the state pair is archived and the brief pair follows
- not_split_because: all three changes share the same target and the same two capabilities; splitting per requirement would make a change factory
- landing_order: state (archived) → gates (this change) → brief

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md`
- seam: protocol
- bounded question: can the validated/research current behavior stay verbatim under current-only names while the compatibility behavior moves to `legacy-runs`?
- adjacent contracts: `docs/spec-trace.md`, the `run-protocol-slim` card, `legacy-runs`, the record/egress tests
- evidence seam: the new legacy validated test, the existing egress test, `pnpm test`
- not in scope: the v9 brief pair, any code change, historical runs
- triggered policies: none: repo documentation/spec move; no admission policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 capability table
- earliest capture layer: `openspec validate --strict` and the `spec-trace` guard
