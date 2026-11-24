# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression and align the navigation expectations
- [x] 1.2 Derive every gate list from `phaseGates`
- [x] 1.3 Record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim status` on a stress run at `simulated`
- [x] 2.2 Falsifier: restore a hand list; the regression goes red

## Delivery Record

- 外部行为: compass 的 Gate 行与 `phaseGates` 完全一致（含 `brief`），短/长案例都对；其它 compass 行不变。
- 影响面: `packages/bizsim-pack/src/lib/navigation.mjs`, `packages/bizsim-pack/src/lib/run-question.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `tests/lib/run/state.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/*.mjs tests/cli/*.mjs tests/lib/cockpit/*.mjs` (559/559), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/run/state.e2e.mjs`, `tests/lib/run/navigation.e2e.mjs`
- 先红检查: 新回归在修复前失败（Gate 行缺 brief），修复后 559/559
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `fb30243e`，APPROVE）指出回归只断言存在 Gate 行（与 `phaseGates` 循环比较是重言）、`navigation → check → gates → navigation` 形成模块环、`long`/`panelPev` 成了死变量；已在同一 change 内把问题读取抽到叶子模块 `run-question.mjs` 破环、回归改为断言渲染行包含每个 gate 名、并清掉死变量

## Deviation Register

- none: scoped to `BUG-280`
