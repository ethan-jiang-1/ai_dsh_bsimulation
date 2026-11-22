# Proposal: archive-audit-containment

## Why

`bsim purge` writes its audit row before deleting the case, so a failed audit
leaves the case in place. The append targets `.archive/_audit.jsonl` through a
bare `fs.appendFileSync`: when that leaf is a symlink, the row lands **outside the
run set** and the case is deleted anyway — evidence elsewhere, case destroyed
([BUG-214](../../../_backlog/bugs/BUG-214-purge-audit-follows-symlink.md)).

## 可观察断言

- 入口: `bsim purge <archived> --id <run_id> --yes` on a run set whose
  `.archive/_audit.jsonl` is a symlink.
- 看到: the command refuses naming the file, nothing is written outside the run
  set, and the archived case stays.
- 反例: restore the bare append; the named regression goes red (the victim file
  appears and the case is gone).

## What Changes

- `appendAudit` `lstat`s the leaf: a symlink or a non-regular file is refused by
  name; a regular file is appended; a missing one is created.
- The `deployment` archive requirement gains the rule and a scenario.
- 明确不做：no change to the purge order (audit first, then delete), no new flag,
  no change to restore/archive.

## Capabilities

### New Capabilities

- none: `deployment` owns the archive and its audit.

### Modified Capabilities

- `deployment`: the purge audit lands in the run set or the purge fails.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-archive.mjs`,
  `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: a normal purge appends as before; a refused audit keeps the case
  and sidecar, exactly as a failed append already does.
- Acceptance: the named regression red then green; the normal purge and the
  `--id` mismatch paths are unchanged.

## Decomposition

- source_issue: `BUG-214-purge-audit-follows-symlink`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one write with one guard.
- not_split_because: the audit write and its refusal are the same evidence rule.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/case-archive.mjs` (`appendAudit`)
- seam: state
- bounded question: may the purge's evidence be redirected by a symlink?
- adjacent contracts: the archive location rule; the failed-audit rollback.
- evidence seam: the real `bsim purge`.
- not in scope: the receipt/audit formats or the purge's `--id` rule.
- triggered policies: `CHARTER.md` (a write stays in the run set)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `appendAudit`
- discovery entry: `bsim purge`
- earliest capture layer: the audit writer
