# Proposal: calc-unit-and-domain-guards

## Why

`openspec/specs/artifacts/scenarios/spec.md` currently checks only that `basis.json` inputs are finite numbers, leaving `bsim calc` and `bsim check --gate scenario` silent (`PASS`) on mixed-currency inputs (`EUR` vs `JPY/month`), double-negative runway inputs (`cash < 0` & `monthly_burn < 0` yielding `+20 months`), and scaled units (`M EUR` / `万元`) collapsing to `0` under `decimals: 0`.

## 可观察断言

- 入口: `bsim calc <runDir>` 与 `bsim check <runDir> --gate scenario`
- 看到: 混币种输入（如 `EUR` vs `JPY/month`）、非物理负值域（如 `cash < 0` / `monthly_burn <= 0` / `headcount <= 0`）以及未换算大单位喂给固定基础币种公式（如 `M EUR` / `万元` 喂给 `calc.human_efficiency.v1`）均明确报错 fail-closed；无 `unit` 的纯数值测试与合法基线保持通过。
- 反例: 若撤掉 `calc.mjs` 的单位一致性或定义域校验，`tests/lib/method/calc.spec.mjs`、`tests/lib/gates/scenario.spec.mjs` 与 `tests/cli/calc.e2e.mjs` 立即失败。

## What Changes

- `packages/bizsim-pack/src/lib/calc.mjs`: add physical sign-domain checks inside `computeMetric` and export `basisUnits` / `validateMetricUnits` checking currency, magnitude scale, and non-monthly burn periods when `basis.json` `unit` metadata is provided.
- `packages/bizsim-pack/scripts/bsim/commands/calc.mjs` & `packages/bizsim-pack/src/lib/gates/scenario.mjs`: pass extracted `basisUnits(items)` into `computeMetric(ref, args, { inputUnits })` so CLI and scenario gate share one validation path.
- `packages/bizsim-pack/src/client/what-if-calc.mjs` & `packages/bizsim-pack/client/client.js`: mirror the same physical sign-domain guards in `computeWhatIfMetric` and rebuild `client.js`.
- `openspec/specs/artifacts/scenarios/spec.md`: update `Deterministic calculator validates numeric Basis inputs` with unit/scale consistency and physical sign-domain requirements.
- 明确不做：不在计算器内硬编码汇率或自动缩放量级；不修改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: `Deterministic calculator validates numeric Basis inputs` adds unit/scale/period consistency and physical sign-domain validation.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/client/client.js`, `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `tests/cli/calc.e2e.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`
- Compatibility: unitless numeric calls remain valid; non-physical or mismatched-unit cases fail closed with explicit diagnostics
- Acceptance: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `tests/cli/calc.e2e.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `pnpm verify:fast`

## Decomposition

- source_issue: `2026-12-03-calc-unit-consistency-and-sign-domain-contract`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一能力 `artifacts/scenarios` 内的闭集公式输入合法性（单位/量纲 + 符号定义域）。
- not_split_because: `calc.mjs` 统一校验与 `bsim calc` / `gates/scenario.mjs` / `what-if-calc.mjs` 消费方同属同一输入契约。
- landing_order: calc-unit-and-domain-guards

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/calc.mjs`
- seam: gate
- bounded question: 闭集公式与 scenario 门禁应如何拒绝混币种、非物理符号定义域与缩尺归零输入？
- adjacent contracts: `artifacts/basis`, `cockpit/ui` (`what-if-calc.mjs`)
- evidence seam: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`, `tests/cli/calc.e2e.mjs`
- not in scope: FX 汇率转换、新增闭集公式
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/calc.mjs`
- discovery entry: `bsim calc <runDir>`, `bsim check <runDir> --gate scenario`
- earliest capture layer: `tests/lib/method/calc.spec.mjs`, `tests/lib/gates/scenario.spec.mjs`
