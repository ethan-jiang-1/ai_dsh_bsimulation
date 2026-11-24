# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression and observe RED
- [x] 1.2 Derive step states from `caseFiles.kind`
- [x] 1.3 Record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `buildProjection(run)` with `basis/BASIS.md` as a directory
- [x] 2.2 Falsifier: revert the kind check; the regression goes red

## Delivery Record

- 外部行为: 某步工件是目录/特殊文件时 `process.steps` 报 `unreadable` 而不是 `ran`；健康案例的五步取值不变。
- 影响面: `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/*.mjs` (107/107), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs`
- 先红检查: 新回归在修复前失败（目录报 ran），修复后 107/107
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）

## Deviation Register

- none: scoped to `BUG-279`
