# Proposal: 2026-10-30-spec-legacy-history

## Why

The legacy purpose claims `run-protocol` states only the current protocol, but that spec still carries v2+/v3+/v4+/v9 floor clauses. The "reference move" requirement names a past refactor rather than an observable contract, and the 19-file rule appears twice (the v8 structure gate and a separate v7 requirement). The simulation-basis captured-research scenario still says `(I5)`, although the assessment contract owns readiness.

## What Changes

- Edit the legacy `Purpose` to say it owns the v7/v8 forms, not that `run-protocol` is current-only.
- REPLACE `The reference move keeps the v7 gate` with `A v7 case keeps its root shims`; the root files and no-migration rules stay.
- MODIFIED `The v8 structure gate follows the current phase`: drop the duplicate 19-file sentence; the v7 requirement owns that list.
- MODIFIED `Captured research is a reference-only source until accepted` in `simulation-basis`: replace `(I5)` with the assessment owner.
- 明确不做：不改 gate 代码，不改 v7/v8 文件集，不迁移任何 case，不新增 requirement。

## Capabilities

### New Capabilities

- none: both capabilities already have owners.

### Modified Capabilities

- `legacy-runs`: two requirements lost a false claim and a duplicate.
- `simulation-basis`: one scenario names the assessment owner instead of I5.

## Impact

- Owner files: `openspec/specs/legacy-runs/spec.md` (including Purpose), `openspec/specs/simulation-basis/spec.md`; the reference-move trace row renames once archived.
- Compatibility: text-only alignment with the v7 gate and assessment; no case migration.
- Acceptance: issue items 11 (the I5 scenario), 13, 14, and 15 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 7/8
- carried_issues: none
- why_this_many: the legacy history and the last I5 scenario share the historical-contract boundary; four blocks across two capabilities fit the ceiling.
- not_split_because: the false purpose, the reference-move title, the duplicate 19-file rule, and the I5 label are all history wording; splitting them would create a second historical owner.
- landing_order: after the basis change; before the brief/panel change.

## Change Focus

- primary owner: `openspec/specs/legacy-runs/spec.md`
- seam: protocol
- bounded question: which v7/v8 clauses are observable contracts, and which are past refactors or duplicates?
- adjacent contracts: `run-protocol` current floor clauses; `simulation-basis` assessment readiness; `tests/lib/state/legacy.test.mjs`.
- evidence seam: the `v7 structure gate keeps the 19-file list` and `reference move keeps the root shims` tests.
- not in scope: gate code, migration, and the v7/v8 file sets.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per rule).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/legacy-runs/spec.md`
- discovery entry: the legacy-runs capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
