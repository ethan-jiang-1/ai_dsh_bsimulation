# Proposal: run-protocol-slim-state

## Why

`run-protocol` still has five requirements that mix current behavior with
v7/v8/legacy clauses. The first pair is the identity record and the rerun
iteration. The current behavior is the v4+ write-once record and the v4+
material rerun; the compatibility behavior is the legacy-run exception
(no record obligation, rerun refused).

OpenSpec rejects a MODIFIED block that drops a scenario, and it rejects
REMOVED + ADDED of the same requirement name. The current requirement therefore
moves to a current-only name with its current text and scenarios, while the
compatibility behavior moves to `legacy-runs`.

## What Changes

- REMOVE the old mixed requirements `A run carries a write-once identity record`
  and `A rerun is a material iteration` with Reason/Migration.
- ADD current-only requirements with new names:
  `A run's identity record is write-once` and
  `A current run's rerun is a material iteration`; their text and scenarios are
  the old blocks with only the compatibility sentence/scenario removed.
- ADD to `legacy-runs`: `A legacy run has no identity-record obligation` and
  `A legacy rerun fails and points to a new run`.
- 明确不做：不碰 validated/research/v9 三对（后续两个 change）；不改
  `bsim init` / `bsim rerun` 行为；不迁移历史 run；不动 `vendor/dsh`。

## Capabilities

### New Capabilities

- none: both capabilities already exist.

### Modified Capabilities

- `run-protocol`: replace the two mixed requirements with current-only names and
  compatible text/scenarios.
- `legacy-runs`: add the two compatibility requirements.

## Impact

- Owner files: `openspec/specs/run-protocol/spec.md`,
  `openspec/specs/legacy-runs/spec.md`, `docs/spec-trace.md`.
- Compatibility: the current identity/rerun behavior is unchanged; the
  compatibility behavior moves to `legacy-runs`; two requirement names change,
  and the spec-trace rows follow.
- Acceptance: `openspec validate run-protocol-slim-state --strict`,
  `pnpm openspec:check`, `pnpm test`, and `pnpm verify` green; one spec-trace row
  per requirement.

## Decomposition

- source_issue: `run-protocol-slim`
- change_count: 3
- why_this_many: the envelope is 4 added/modified; this pair costs 2 current ADDED + 2 legacy ADDED = 4; the other two changes carry the remaining pairs
- not_split_because: all three changes share the same target and the same two capabilities; splitting per requirement would make a change factory
- landing_order: state (this change) → gates → brief

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md`
- seam: protocol
- bounded question: can the current identity/rerun behavior stay verbatim under a current-only name while the compatibility behavior moves to `legacy-runs`?
- adjacent contracts: `docs/spec-trace.md`, the `run-protocol-slim` card, `legacy-runs`
- evidence seam: the existing run-record and failure-rerun tests; `pnpm test`
- not in scope: validated/research/v9 pairs, any code change, historical runs
- triggered policies: none: repo documentation/spec move; no admission policy path applies

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 2 capability table
- earliest capture layer: `openspec validate --strict` and the `spec-trace` guard
