# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression and observe RED
- [x] 1.2 Refuse a structural question shape and verify the RUN.md round trip
- [x] 1.3 Record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim init --question '# Heading'` and the benign-question confirm path
- [x] 2.2 Falsifier: revert a check; the regression goes red

## Delivery Record

- 外部行为: 结构性单行问题在 init 阶段被具名拒绝且不残留案例；普通问题在 H0 后原样读出；损坏 JSON 的消息保持 `must be a JSON object`。
- 影响面: `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `tests/cli/lifecycle.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/*.mjs tests/lib/run/*.mjs` (451/451), `node checks/test/census.mjs`
- 证据坐标: `tests/cli/lifecycle.e2e.mjs`
- 先红检查: 新回归在修复前失败（`# Heading` 被接受、读回为空），修复后 451/451
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）

## Deviation Register

- `read.mjs` 的损坏 JSON 文案回到 `must be a JSON object`：这是 `readJsonObject` 既有契约的一部分（`read.mjs:45` 早已如此），本 change 把它在 `describeArtifactProblem` 里对齐，属于同一读取面的措辞统一，不是无关改动
