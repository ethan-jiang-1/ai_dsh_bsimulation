# Tasks: calc-numeric-strictness-and-scenario-gate

## 1. RED Regressions & Implementation

- [x] 1.1 Add 3 RED regression tests in `tests/lib/method/calc.spec.mjs` (`BUG-343`, `BUG-421`) and `tests/lib/gates/scenario.spec.mjs` (`BUG-422`) and observe 3/3 RED before implementation.
- [x] 1.2 Export single-owner `parseStrictNumeric` in `packages/bizsim-pack/src/lib/calc.mjs` rejecting European comma-decimal formats, arrays, booleans, objects, and hex/octal/binary literals, and route `numericBasisValues` and `computeMetric` through it.
- [x] 1.3 Wire `parseStrictNumeric` into `packages/bizsim-pack/src/lib/gates/scenario.mjs::numberFrom`, validate `model.json` `formula_ref`/`unit`, enforce exact column headers (`checkDriverTree`, `checkScenarioMatrix`), and reject duplicate scenario rows and placeholder `no_alternative_reason`.

## 2. Sighting & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json` and verify 84/84 GREEN across `calc.spec.mjs`, `scenario.spec.mjs`, `calc.e2e.mjs`, `artifact-gates.spec.mjs`, `cockpit-studio.spec.mjs`, and `defensive-coverage.spec.mjs` + `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-343`, `BUG-421`, `BUG-422`, move all 3 to `已落修`, verify 3/3 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `calc.mjs::parseStrictNumeric` 统一收口 `numericBasisValues`、`computeMetric` 与 `gates/scenario.mjs::numberFrom`，对欧式小数逗号（`1.234,56`、`12,34`）、JSON 数组（`[10, 20]`）与非十进制字面量（`0x10`/`0o10`/`0b10`）显式 fail-closed；`scenario` 门禁新增 `model.json` `formula_ref`/`unit` 一致性校验、`Driver Tree`/`Scenario Matrix` 精确列头匹配（拒绝 `not_<column>`）、重复情景名拦截与 `no_alternative_reason` 占位符拦截。
- 影响面: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: gate / strict decimal parsing and scenario model/header integrity (F4)
- 选层理由: `tests/lib/method/calc.spec.mjs` 与 `tests/lib/gates/scenario.spec.mjs` 直接测试 `numericBasisValues`、`computeMetric` 与 `runGate(runDir, 'scenario')`，同时回归 `tests/cli/calc.e2e.mjs` 等 6 套套件（84/84）。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (229 suites); `node --test tests/lib/method/calc.spec.mjs tests/lib/gates/scenario.spec.mjs tests/cli/calc.e2e.mjs tests/lib/gates/artifact-gates.spec.mjs tests/contracts/cockpit-studio.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (84/84 pass); `pnpm verify:fast` (21/21 PASS); `pnpm backlog:prove-red` 3/3 RED -> GREEN
- 证据坐标: `tests/lib/method/calc.spec.mjs` (`BUG-343`, `BUG-421`); `tests/lib/gates/scenario.spec.mjs` (`BUG-422`)
- 先红检查: 3/3 FAIL before implementation (`1.234,56 must not silently parse as 1.23456`, `B-ARR1 must be rejected by numericBasisValues`, `model.json formula_ref/unit drift must fail`)
- 未执行的检查: Cluster C5 full `pnpm test:spec` (run after C5c closes)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh`, pinned module surfaces, or undecided currency/sign policy (`2026-12-03-calc-unit-consistency-and-sign-domain-contract`).
