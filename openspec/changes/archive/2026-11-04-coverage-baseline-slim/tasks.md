# Tasks

## 1. Gate and baseline

- [x] 1.1 `coverage-gate.mjs`: known file list + new-file floor + missing-record
  + stale-path + total branch floor; remove metrics/tolerance/warnings — check:
  unit fixtures cover each error and the known-low pass.
- [x] 1.2 `coverage-baseline.json`: rewrite from 83 metric entries to a path
  list plus `branchFloor`/`newFileFloor` — check: 93 lines, 83 paths.
- [x] 1.3 `coverage.mjs --update`: write `productFiles(root)` paths and preserve
  the floors; no lcov required — check: the updated baseline passes the gate.
- [x] 1.4 `tests/checks/coverage-gate.test.mjs`: rewrite for the slim semantics —
  check: 8 fixtures green.

## 2. Docs and decision

- [x] 2.1 `checks/README.md`: known-file list, new-file floor, missing record,
  stale path, total branch floor; no advisory — check: `pnpm verify`.
- [x] 2.2 D108 supersedes D105's per-file advisory layer — check: `pnpm verify`.
- [x] 2.3 Full coverage run and Delivery Record.

## Delivery Record

- 外部行为: 无产品行为；coverage baseline 从 83 个指标条目变成 83 个路径；
  gate 只保留新文件 floor、已知无记录、stale 路径、总分支 floor。
- 影响面: `checks/quality/coverage-gate.mjs`、
  `checks/quality/coverage-baseline.json`、`checks/verify/coverage.mjs`、
  `tests/checks/coverage-gate.test.mjs`、`checks/README.md`、D108；
  无产品/schema 变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:coverage` **96.84 / 85.64 / 97.76**，
  `coverage:gate` PASS（83 product files）；gate fixture 8/8；baseline 426 →
  93 行。
- 未执行的检查: `pnpm verify`/`pnpm test` 在最终验证补跑；无产品代码变化。

## Deviation Register

- per-file exact comparison removed: accepted; identical runs moved 1–12pp, so
  the advisory was not a gate. Known files remain debt; new files and the total
  branch floor are the executable guards. A test-isolation research card can
  revisit a per-file hard gate.
