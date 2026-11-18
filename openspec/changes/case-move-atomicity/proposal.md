# Proposal: case-move-atomicity

## Why

`archiveCase` moves the case under `.archive/` and *then* appends the archive row to
`logs/checks.md`; `restoreCase` moves it back to the run set and then appends the restore
row. When the append fails (for example `logs/checks.md` is a directory, EISDIR), the
command reports `G19: append failed` while the case is already at the destination (and, for
archive, the sidecar is written). The caller sees "failed" and the tree says "moved"; a
retry reports "case not found".

Cards: [`BUG-131`](../../../_backlog/bugs/BUG-131-archive-append-failure-after-move.md)
(primary), [`BUG-139`](../../../_backlog/bugs/BUG-139-restore-append-failure-after-move.md).

## 可观察断言

- 入口: `bsim archive`/`bsim restore` and `pnpm test:spec`.
- 看到: with an unwritable `logs/checks.md`, the command fails and the case stays where it
  was — archive leaves it in the run set with no sidecar; restore leaves it archived with
  its sidecar; a rollback that itself fails names the moved path.
- 反例: remove the rollback; both named regressions go red with the case moved.

## What Changes

- `packages/bizsim-pack/src/lib/case-archive.mjs`: the audit append is wrapped with the
  move; on failure the move is undone (archive also removes its sidecar) and the error
  says what happened; a rollback failure names the destination and both errors.
- Two regressions in `tests/lib/case/case-archive.spec.mjs`.
- 明确不做：changing the move's destination naming, the sidecar schema, the lock check, or
  the successful audit row.

## Capabilities

### New Capabilities

- none: it makes the existing lifecycle transaction-safe.

### Modified Capabilities

- `run-protocol`: a move and its audit row are one action; an unwritable log rolls the
  move back.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-archive.mjs`,
  `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (a re-cut).
- Compatibility: the success path is byte-identical (same target, sidecar, audit row); the
  failure path now leaves the tree where the error says it is.
- Acceptance: the two regressions red before the change and green after; `pnpm test:spec`,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-131-archive-append-failure-after-move`
- change_count: 1
- this_change: none
- carried_issues: `BUG-139-restore-append-failure-after-move`
- why_this_many: one ordering rule in the two lifecycle moves that share it.
- not_split_because: archive and restore live in one module and would otherwise get two
  copies of the rollback.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the move/audit sequence in `case-archive.mjs`
- seam: state
- bounded question: When does a failed command leave a moved case?
- adjacent contracts: the sidecar, the target naming, the lock check, the audit row.
- evidence seam: `tests/lib/case/case-archive.spec.mjs` with an unwritable log.
- not in scope: the destination naming, the sidecar schema, or the purge audit.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the move/audit sequence in `packages/bizsim-pack/src/lib/case-archive.mjs`
- discovery entry: `bsim archive`/`bsim restore` and `pnpm test:spec`
- earliest capture layer: the audit append
