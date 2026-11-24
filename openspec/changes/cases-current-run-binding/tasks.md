# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression `tests/lib/cockpit/cases-current-run.spec.mjs :: Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current` and observe RED (`case-a` marked instead of `case-b`)
- [x] 1.2 Keep absent-vs-null in `packages/bizsim-pack/src/client/store.mjs`, make the host binding win in `packages/bizsim-pack/src/client/surfaces/cases.mjs`, and rebuild `packages/bizsim-pack/src/client/client.js`
- [x] 1.3 Re-run the cockpit suites and record the new suite in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: Cockpit Cases with a host payload binding `case-b` while the session owns `case-a`, and the same payload with `currentRun: null`
- [x] 2.2 Falsifier: revert `cases.mjs`/`store.mjs`; the named regression goes red

## Delivery Record

- 外部行为: Cockpit Cases 现在只把宿主绑定的 run 标为 current：宿主返回 `currentRun` 时以它为准（不再被会话旧的 owner 行覆盖），返回 `null` 时不标任何卡，旧 projection 完全不带 `currentRun` 时仍回落到会话自己的行/工作目录；`current` 只有一个，不再出现两张卡同时高亮。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/cases-current-run.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`（后两项来自本 change 的 release re-cut）
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cases-current-run.spec.mjs` (1/1), `node --test tests/contracts/cockpit-client.spec.mjs` (48/48), `node --test tests/lib/cockpit/*.mjs` (105/105), `node tools/build/client.mjs`, `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/cockpit/cases-current-run.spec.mjs`
- 先红检查: 新回归在修复前失败（`case-a` 被标为 current 而非 `case-b`），修复后 1/1 通过
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）
- 审查修正: 独立审查（subagent `0e462d08`，CHANGES-REQUIRED）指出 `/bizsim/cases` 在无绑定时**省略** `currentRun`，客户端会把真实未绑定当成旧 projection 而回落 owner 行；已在同一 change 内让路由始终返回 `currentRun: null`，并同步 `cockpit-cases.e2e.mjs` 的 payload 断言；另修 `'currentRun' in data` 对非对象体的 TypeError

## Deviation Register

- 回归落在新 suite `tests/lib/cockpit/cases-current-run.spec.mjs` 而非卡片原先命名的 `reachability.spec.mjs`（卡片 `## 本该红的检查` 已说明该文件未覆盖此交互）：同一 `Cases` 在该文件里共享模块级 store，状态跨用例污染，无法稳定复现；新文件是同一公共表面（Cockpit Cases）的专用回归入口
