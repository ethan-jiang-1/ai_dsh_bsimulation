# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Validate the settings enums/version before normalizing, and reject a non-string or NUL path target
- [x] 1.3 Let `pendingHitl` record the ledger failure for the cases row, and record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `POST /bizsim/run-settings` with an unknown value, and `assertContainedPath(root, 42)`
- [x] 2.2 Falsifier: revert the strict validation or the string assertion; the regression goes red

## Delivery Record

- 外部行为: 设置 POST 对未知枚举/未知版本返回 400 并点名字段且不写文件；`assertContainedPath` 对非字符串或含 NUL 的目标以 `G17` 拒绝；Cockpit cases 行的不可读账本错误重新可见；合法输入不变。
- 影响面: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/run/run-settings.spec.mjs`, `tests/lib/run/paths.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit-cases.e2e.mjs tests/lib/cockpit/*.mjs tests/lib/run/run-settings.spec.mjs tests/lib/run/paths.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/gates/artifact-gates.spec.mjs` (224/224), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/run/run-settings.spec.mjs`, `tests/lib/run/paths.spec.mjs`
- 先红检查: 两个新回归在修复前失败（未知枚举被归一化写入、数字目标被强转），修复后 224/224
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `c26841bc`，CHANGES-REQUIRED）指出 cases 行把 `pendingHitl` 的任意 artifact 错误当成致命 `row.error`（会让可读案例不可打开）、`v` 仍被 `Number()` 强转；已在同一 change 内只折叠 `decisions/DECISIONS.md:` 这一类并改为严格比较

## Deviation Register

- none: scoped to `BUG-262` and `BUG-273`
