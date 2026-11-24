# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Classify the digest/calc reads, let `pendingBlockRequest` report a wrong-kind artifact, and make `status` name compass-artifact problems
- [x] 1.3 Record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim digest`/`calc` on a fresh run, and `bsim status` with `decisions/DECISIONS.md` as a directory
- [x] 2.2 Falsifier: revert a classification; the regression goes red

## Delivery Record

- 外部行为: `bsim digest`/`calc` 对缺失工件报 `… is missing; this run has not reached the … phase` 并以非零退出；`bsim status` 对目录/不可读的 compass 工件报 `<rel> is a directory, not a regular file` 并以 `2` 退出；不再泄漏 `ENOENT`/`EISDIR`。
- 影响面: `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/commands.spec.mjs tests/cli/commands-errors.e2e.mjs ...` (broad set green), `node checks/test/census.mjs`
- 证据坐标: `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`
- 先红检查: 两个新回归在修复前失败（`ENOENT`/`EISDIR` 泄漏），修复后通过
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `84b88531`，CHANGES-REQUIRED）指出 digest/calc 在目录工件上仍透传 `EISDIR`、status 对 FEEDBACK 双重报告、`kind` 用 `lstat` 会把案内软链误判为 other；已在同一 change 内改用 `describeArtifactProblem`（不含 errno）、只由 `pendingBlockRequest` 报 FEEDBACK、`kind` 改为 `stat`（案内软链按目标类型），并补目录工件回归

## Deviation Register

- none: scoped to `BUG-277` and `BUG-278`
