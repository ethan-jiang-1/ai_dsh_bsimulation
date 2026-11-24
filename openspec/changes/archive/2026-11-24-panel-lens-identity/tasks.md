# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions (`panel needs three distinct lenses, not three files`; `a verdict outside the panel vocabulary fails the panel gate`) and observe RED
- [x] 1.2 Require `lens`, export `PANEL_VERDICTS`, count distinct lenses, and export `panelVerdictClass` in `packages/bizsim-pack/src/lib/gates/panel.mjs`; consume it from both cockpit builders
- [x] 1.3 Inject `lens` from the filename in the panel fixtures (`tests/lib/gates/artifact-gates.spec.mjs`) and record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'panel')` with three verdict files naming one lens, and with `verdict: mostly_yes`
- [x] 2.2 Falsifier: revert the distinct-lens count or the vocabulary check; the named regression goes red

## Delivery Record

- 外部行为: `bsim check <run> --gate panel` 现在把座位算作 distinct lens（三个同 lens 或缺 lens 的 verdict 失败并列出实际 lens），并只接受 `support|strong_support|conditional|oppose|strong_oppose` 五个取值；Cockpit 的 seat/distribution 计数改由门禁导出的同一个映射分桶；三 lens + 合法取值的 panel 行为不变。
- 影响面: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/lib/cockpit/reachability.spec.mjs` (102/102), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`
- 先红检查: 两个新回归在修复前失败（三同 lens 仍 PASS；`mostly_yes` 仍 PASS），修复后全绿
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮收尾统一执行）
- 审查修正: 独立审查（subagent `b504b8aa`，APPROVE）指出 panelist preset 的固定字段漏了 `lens`、distinct-lens 比较未折叠大小写；已在同一 change 内补 `lens` 到 preset、按 `trim().toLowerCase()` 归一，并避免缺 `lens` 时重复报错

## Deviation Register

- none: scoped to `BUG-263` and `BUG-264` within the panel-identity contract
