# Tasks

## 1. Compare each hand copy with its source

- [x] 1.1 Red: `tests/contracts/doc-structure.spec.mjs` :: `the contracts README counts the suites it lists`
- [x] 1.2 Red: `tests/contracts/spec-trace.spec.mjs` :: `the specs name the current run schema the pack writes`
- [x] 1.3 `tests/contracts/README.md` states thirty-three (the live count)
- [x] 1.4 `openspec/specs/run-gates/spec.md` names v11 as the current schema
- [x] 1.5 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: both suites green on the fixed carriers; a one-line revert of each goes red naming
  the file and both numbers
- [x] 2.2 Falsifier: `Thirty-one` / `(v10)` restored; the matching regression fails

## Delivery Record

- 外部行为: the contracts README's suite count and every spec's "current run_schema_version (vN)" claim are compared with their source (the directory, RUN_SCHEMA_VERSION) by two contract suites, so a drift fails a test instead of ageing silently; the two carriers state the true values.
- 影响面: `tests/contracts/README.md`, `openspec/specs/run-gates/spec.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：README 计数 31 ≠ 33、run-gates 说 v10 而 pack 写 v11；修复后两条断言绿，`pnpm test` 185 files、`pnpm verify` 21 gates；两个反向补丁各自确认 RED。
- 证据坐标: `tests/contracts/doc-structure.spec.mjs` :: `the contracts README counts the suites it lists`; `tests/contracts/spec-trace.spec.mjs` :: `the specs name the current run schema the pack writes`
- 先红检查: the README said thirty-one (33 on disk) and run-gates said v10 (the pack writes v11)
- 未执行的检查: none

## Deviation Register

- 两个检测器（`tests/contracts/doc-structure.spec.mjs`、`tests/contracts/spec-trace.spec.mjs`）在红测提交
  `b759716d` 里落地，早于本 change 的窗口起点，因此不在“影响面”清单内；它们各带一条断言，
  由卡的 `prove-red` 与 `pnpm test` 覆盖。
