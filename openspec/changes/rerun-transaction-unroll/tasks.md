# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression `tests/lib/run/failure-rerun.e2e.mjs :: rerun leaves iteration directories untouched and retryable when state/compass commit fails` and observe RED (`history/iter-0` left behind)
- [x] 1.2 Return `{ history, undo }` from `rotateRunIterationDirs` and call `rotation.undo()` when `mutateState` throws in `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`
- [x] 1.3 Re-run the rerun suites and record the new test count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim rerun <run> --reason …` on a `simulated` run whose `frame/GOAL.md` is a `G18` symlink, then the same command after restoring the file
- [x] 2.2 Falsifier: remove `rotation.undo()`; the named regression goes red

## Delivery Record

- 外部行为: `bsim rerun` 现在把“轮转 + state/compass 提交”当作一个事务：`mutateState`/`deriveCompass` 失败时轮转被撤销（目录回原位、`history/iter-<old>` 不残留、`iteration`/`revision` 不推进），修好原因后同一 `bsim rerun` 可重试成功；成功的 rerun 行为不变。
- 影响面: `packages/bizsim-pack/src/lib/write.mjs`, `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`, `tests/lib/run/failure-rerun.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/failure-rerun.e2e.mjs` (10/10), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/run/failure-rerun.e2e.mjs`
- 先红检查: 新回归在修复前失败（`no history dir is left behind` / `true !== false`），修复后 10/10 通过
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-249` within the rerun transaction contract
