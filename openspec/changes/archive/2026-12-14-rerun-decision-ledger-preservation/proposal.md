# Proposal: rerun-decision-ledger-preservation

## Why

`bsim rerun` rotates every per-iteration artifact directory, and `decisions/` was on that list. Two whole-case facts died with it: the H0 `frame_run confirm` row that `--gate frame` (and therefore `--gate all`) needs, and the highest issued `DEC-*` id (BUG-737). After one material rerun the case can never pass its frame gate again — the row cannot be re-recorded because `frame_run` is an intake decision — and the next decision reissues `DEC-001`, duplicating an id the archived ledger already holds.

## 可观察断言

- 入口: `bsim rerun <run> --reason <text>` on a reviewed `decision_review` case, then `bsim check --gate frame` and `bsim decide --type basis_authorize`.
- 看到: the frame gate still passes; the confirmed H0 row is present in the live ledger; the new decision's id is greater than every id in the live and archived ledgers; the comparison set still starts a fresh round.
- 反例: restoring `decisions` to the rotation list brings both defects back, and the named regression goes red.

## What Changes

- `bsim rerun` keeps rotating the per-iteration artifacts but carries the confirmed `frame_run` row (the H0 fact) into the fresh ledger, through one reader (`archivedDecisionLines`) that names the archived iteration.
- The id allocator (`nextDecisionId`) also reads `history/iter-*/decisions/DECISIONS.md`, so an id issued in any earlier iteration is never reissued.
- 明确不做: no change to the rotation/rollback mechanics beyond the carried row; no attempt to repair cases already broken by an earlier rerun beyond the id fix; no `state.json` shape change; no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/decisions.ts`
- Compatibility: cases that never reran are untouched; an archived-only ledger still yields empty rows; a grammar-broken archived ledger is skipped for the id scan and the carry, not thrown.
- Acceptance: `tests/cli/commands.spec.ts` (the named regression), `tests/lib/run`, `tests/lib/gates`, `pnpm backlog:prove-red BUG-737`.

## Decomposition

- source_issue: `BUG-737-rerun-wipes-decisions-breaking-frame-gate-and-recycling-dec-id`
- change_count: 1
- this_change: `rerun-decision-ledger-preservation`
- carried_issues: none
- why_this_many: one contract (a rerun starts a fresh material iteration without losing whole-case facts) and one owner (the rerun command + the ledger reader).
- not_split_because: both symptoms come from the same rotation decision; the carry and the id scan are the two halves of "which facts belong to the case".
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- seam: state
- bounded question: what does one material rerun own — the iteration's artifacts, or the case's H0 provenance and id space?
- adjacent contracts: `run/lifecycle` rerun atomicity, `run/protocol` decision ids and H0 frame, `run/gates` frame gate
- evidence seam: in-process real CLI handlers (`tests/cli/commands.spec.ts`)
- not in scope: repairing already-broken cases' frame rows, `comparisonSet` scoping, cockpit projection of history
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- discovery entry: `bsim rerun <runDir> --reason <text>`
- earliest capture layer: in-process CLI handler (`tests/cli/commands.spec.ts`)
