# Proposal: case-identity-containment

## Why

Two case-identity boundaries still accept a path that names something other than
this case:

- `bsim import`/`migrate-case`/`restore` accept an empty `<workspace>/runs` as a
  case target and put the bundle at the run-set root, after which `bsim list`
  refuses the workspace
  ([`BUG-073`](../../../_backlog/bugs/BUG-073-case-writer-accepts-run-set-root.md));
- `bsim publish` accepts a `deliverables/presented` event for a **different**
  case with the same basename, because the moved-case fallback compares only the
  path suffix
  ([`BUG-074`](../../../_backlog/bugs/BUG-074-publish-presented-final-suffix.md)).

Both are one boundary: a case target or a presented FINAL must be identified as
*this* case, not merely a path with the right leaf name.

## 可观察断言

- 入口: `bsim import`/`migrate-case`/`restore --to` with `<workspace>/runs` as the target; `bsim publish` with a presented FINAL from another case with the same basename.
- 看到: the writer refuses the run-set root and writes nothing; publish fails closed, names the receipt/log, and leaves `closed_unpublished`; a case leaf and a recorded migration source still work.
- 反例: restore `assertCaseRoot` in the writers or the `endsWith` fallback in `presentedFinal`; the two new tests go red.

## What Changes

- `lib/paths.mjs` gains `assertCaseTarget`: a case root plus a refusal of a
  run-set directory (basename `runs`, a `.bizsim.json`, or a child run bundle).
  `importCase`, `migrateCase`, and `restoreCase` use it.
- `presentedFinal` accepts the current FINAL by path/realpath, or an event whose
  case root is the case's recorded `logs/migration.json` source; the basename
  suffix fallback is removed. `migrate-case` writes that migration record.
- 明确不做：requiring every target to be under `<runs>` (existing migrate targets
  outside it stay valid), changing the receipt schema, or rewriting a moved
  case's log.

## Capabilities

### New Capabilities

- none: `deployment` owns case placement; `run-protocol` owns publish evidence.

### Modified Capabilities

- `deployment`: a case writer refuses the run-set root as a target.
- `run-protocol`: a presented FINAL reconciles by case identity, not a basename suffix.

## Impact

- Owner files: `src/lib/paths.mjs`, `src/lib/case-export.mjs`, `scripts/bsim/commands/migrate.mjs`, `src/lib/case-archive.mjs`, `src/lib/publish.mjs`, `tests/cli/export.e2e.mjs`, `tests/lib/gates/publish.spec.mjs`.
- Compatibility: a case leaf target and a real current/migrated FINAL behave as before; the run-set root and a same-named other case are refused.
- Acceptance: two red-first tests; `pnpm test`, `pnpm verify:fast`, `prove-red` for BUG-073/074.

## Decomposition

- source_issue: `BUG-073-case-writer-accepts-run-set-root`
- change_count: 1
- this_change: none
- carried_issues: `BUG-074-publish-presented-final-suffix`
- why_this_many: one "is this our case?" identity boundary across the write and publish paths.
- not_split_because: both fixes need the same identity rule; a suffix/leaf-name check is the shared defect.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `deployment` + `run-protocol`
- seam: protocol
- bounded question: What makes a target or a presented FINAL this case?
- adjacent contracts: `assertCaseRoot`, archive/import layout, present receipt.
- evidence seam: one import test and one publish test, both negative.
- not in scope: requiring all case targets under runs, receipt schema, rewriting logs.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `assertCaseTarget` in `src/lib/paths.mjs`; `migrationSource` in `src/lib/publish.mjs`
- discovery entry: `bsim import`, `bsim migrate-case`, `bsim restore`, `bsim publish`
- earliest capture layer: the writer target guard / publish reconciliation
