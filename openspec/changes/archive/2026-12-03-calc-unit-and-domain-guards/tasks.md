# Tasks

## 1. Unit consistency and physical sign-domain guards

- [x] 1.1 Add RED tests in `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `tests/cli/calc.e2e.mjs`, and `tests/contracts/cockpit-charts-whatif.spec.mjs` for mixed currencies (`EUR` vs `JPY/month`), double-negative runway (`cash < 0`, `monthly_burn < 0`), and scaled units (`M EUR`, `万元`) in `calc.human_efficiency.v1`.
- [x] 1.2 Implement `basisUnits`, `validateMetricUnits`, and sign-domain checks in `packages/bizsim-pack/src/lib/calc.mjs`; wire `basisUnits` in `scripts/bsim/commands/calc.mjs` and `src/lib/gates/scenario.mjs`; mirror sign-domain checks in `src/client/what-if-calc.mjs` and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Run `calc`, `scenario`, `cockpit-charts-whatif`, `cockpit-studio` tests, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting & Independent Review

- [x] 2.1 Real entry: `bsim calc` and `bsim check --gate scenario` reject mixed-currency, negative-domain, and scaled-precision-collapse cases in `calc.e2e.mjs` and `scenario.spec.mjs`.
- [x] 2.2 Falsifier: bypassing `validateMetricUnits` or domain checks turned all 4 new test cases RED before implementation (`4/35` failures).
- [x] 2.3 Independent subagent review (`seam: gate` guard per `_backlog/AGENTS.md`).

## Delivery Record

- 外部行为: `calc.mjs`、`bsim calc` 与 `bsim check --gate scenario` 统一校验输入物理符号定义域（`cash >= 0`、`monthly_burn > 0`、`customers > 0`/`>= 0`、`spend >= 0`、`revenue >= 0`、`headcount > 0`、`0 <= margin <= 1`、`lifetime_months >= 0`）与 `basis.json` `unit` 一致性（混币种/混量级/非月度 `monthly_burn`/未换算缩尺与非定锚币种），`what-if-calc.mjs` 同步镜像符号定义域约束并重建 `client.js`。
- 影响面: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/client/client.js`, `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `tests/cli/calc.e2e.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / numeric domain & unit consistency
- 选层理由: `calc.spec.mjs` and `scenario.spec.mjs` test `computeMetric` and `runGate(..., 'scenario')` in-process, `calc.e2e.mjs` exercises the real CLI, and `cockpit-charts-whatif.spec.mjs` verifies the client mirror.
- 台阶: 2
- 实际跑了什么: `pnpm build:client` + `pnpm test:census` (230 suites) + `node --import ./checks/test/preload.mjs --test tests/lib/method/calc.spec.mjs tests/lib/gates/scenario.spec.mjs tests/cli/calc.e2e.mjs tests/contracts/cockpit-charts-whatif.spec.mjs tests/contracts/cockpit-studio.spec.mjs tests/checks/test/suite-discovery.test.mjs` (52/52 pass); `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/lib/method/calc.spec.mjs :: computeMetric enforces physical sign domains and unit consistency`; `tests/lib/gates/scenario.spec.mjs :: scenario gate rejects mixed currencies, double-negative runway, and scaled precision-collapsing inputs`; `tests/cli/calc.e2e.mjs :: bsim calc rejects mixed currencies and negative domain inputs`; `tests/contracts/cockpit-charts-whatif.spec.mjs :: WHAT_IF_FORMULAS stays isomorphic with src/lib/calc.mjs and safely refuses zero-divisors and non-finite inputs`
- 先红检查: `node --import ./checks/test/preload.mjs --test tests/lib/method/calc.spec.mjs tests/lib/gates/scenario.spec.mjs tests/cli/calc.e2e.mjs tests/contracts/cockpit-charts-whatif.spec.mjs` failed 4/35 before `calc.mjs`/`scenario.mjs`/`what-if-calc.mjs` changes
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to final verification

## Deviation Register

- none
