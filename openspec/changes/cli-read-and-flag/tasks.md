# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Classify the index read with `caseFiles.kind` and validate `--tail` before `requireDir`
- [x] 1.3 Record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim index` with a directory `INDEX.md`, and `bsim trace --tail abc`
- [x] 2.2 Falsifier: revert either rule; the regression goes red

## Delivery Record

- 外部行为: `bsim index` 对目录/不可读 `INDEX.md` 具名拒绝；`bsim trace --tail` 对非正整数以退出码 2 拒绝（与渲染层的正整数语义一致）；合法调用不变。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`, `tests/cli/runs.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/runs.e2e.mjs tests/cli/commands-errors.e2e.mjs` (40/40), `node checks/test/census.mjs`
- 证据坐标: `tests/cli/runs.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`
- 先红检查: 两个新回归在修复前失败（目录抛 EISDIR、`--tail abc` 静默回落），修复后 40/40
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `1cb414ba`，CHANGES-REQUIRED）指出 `--tail 0` 与渲染层“正整数”语义矛盾、超大值无上限、可读文件仍可能抛原始读错；已在同一 change 内把规则收成 `^[1-9]\d*$`（positive integer）、给 INDEX 读取加具名兜底，并补 `0`/`-5`/超大值断言

## Deviation Register

- none: scoped to `BUG-271` and `BUG-272`
