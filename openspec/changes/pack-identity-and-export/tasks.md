# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Require the 4-tuple in `compareAgentPack`, export `isSessionLogName`, and pass it as a name predicate to `collectCaseFiles`
- [x] 1.3 Record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'agent-pack')` with a renamed pack, and `bsim export` with a session log in the case
- [x] 2.2 Falsifier: revert either rule; the regression goes red

## Delivery Record

- 外部行为: `agent-pack` 门禁要求身份四元组（name/version/digest/assetsDigest）全等；`bsim export` 无论会话日志位于何处都不导出，`manifest.excluded` 与实际一致；正常案例不变。
- 影响面: `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/lib/gates/agent-pack.e2e.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`（来自本 change 的 release re-cut `431faab9`）
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/agent-pack.e2e.mjs tests/cli/export.e2e.mjs` (18/18), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/gates/agent-pack.e2e.mjs`, `tests/cli/export.e2e.mjs`
- 先红检查: 两个新回归在修复前失败（改名/换资产仍 match、日志被导出），修复后 18/18
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `7cb531c7`，APPROVE）指出 accept 路径未写进 delta、`assetsDigest` 缺失的 v10 案例需要重新绑定、导出回归只放在根目录；已在同一 change 内补 accept 例外、迁移说明与嵌套目录断言

## Deviation Register

- none: scoped to `BUG-267` and `BUG-268`
