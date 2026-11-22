# Tasks

## 1. Keep the evidence in the run set

- [x] 1.1 Red: `tests/lib/case/case-archive.spec.mjs` :: `purge refuses a symlinked audit file and keeps the case`
- [x] 1.2 `appendAudit` `lstat`s the leaf; a symlink or non-regular file is refused by name
- [x] 1.3 Add the `docs/spec-trace.md` row before the archive (the requirement merges then)
- [x] 1.4 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim purge` on a run set with a symlinked `.archive/_audit.jsonl` refuses and the
  victim file stays absent; a normal purge appends and deletes
- [x] 2.2 Falsifier: restore the bare append; the named regression goes red (victim written, case gone)

## Delivery Record

- 外部行为: `bsim purge` writes its audit row only into `<workspace>/runs/.archive/_audit.jsonl`; a symlink or non-regular file at that path is refused by name before any write, nothing lands outside the run set, and the archived case stays.
- 影响面: `packages/bizsim-pack/src/lib/case-archive.mjs`, `tests/lib/case/case-archive.spec.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：symlink 审计行被写到工作区外且案件被删；修复后 case-archive 9/9、archive e2e 7/7；`pnpm verify` 21 gates。归档前 `spec-trace` 对新 ADDED requirement 的那一行先红，合并后转绿。
- 证据坐标: `tests/lib/case/case-archive.spec.mjs` :: `purge refuses a symlinked audit file and keeps the case`
- 先红检查: the append followed the link and the case was deleted
- 未执行的检查: none

## Deviation Register

- none: no deviation
