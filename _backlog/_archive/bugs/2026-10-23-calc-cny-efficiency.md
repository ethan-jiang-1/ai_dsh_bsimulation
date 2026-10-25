# BUG: Calculator cannot express CNY human efficiency

> 严重级别: P1 | 发现: 2026-10-23 | 状态: 已修 
> 修复: 2026-10-23-calc-cny-efficiency

## 症状

A real v9 case run is at `simulated`. The scenario gate requires a
`## Derived Metrics` row with a registered `formula_ref`, but the deterministic
calculator registers only EUR SaaS formulas (`calc.revenue.v1`,
`calc.cac.v1`, `calc.ltv.v1`, `calc.runway.v1`). The case's core metric — 人效 =
营业收入 ÷ 人数, `CNY/person` — has no honest formula. Using an EUR formula would
fake the currency; hand-writing the number would bypass the gate.

## 根因

`packages/bizsim-pack/src/lib/calc.mjs` has a closed `FORMULAS` registry with
EUR units and SaaS parameter shapes. There is no human-efficiency formula and no
CNY unit, so a CNY business cannot put its decision-critical metric through the
v9 derived-metrics gate.

## 复现

1. `runs/<case>` (v9, `simulated`, Basis approved).
2. Write a `## Derived Metrics` row for 人效; the only registered formulas
   require `customers/arpu`, `spend/customers`, `arpu/margin/lifetime`, or
   `cash/monthly_burn`, and all return `EUR`.
3. The row either names an unknown formula (gate: unknown formula_ref) or fakes
   the unit; `bsim check --gate scenario` cannot be made honest.

## 修好判据

- Register `calc.human_efficiency.v1` with parameters `revenue`, `headcount`,
  unit `CNY/person`, decimals `0`; `computeMetric` returns the expected integer for a
  CNY revenue / headcount pair and fails on missing/extra/non-numeric inputs.
- Existing formulas and their units/decimals are unchanged.
- The v9 case scenario can name this formula with `B-*` inputs and pass the
  `scenario` gate without hand-written outputs.
- Keyless test covers the new formula; `pnpm test`/`pnpm verify` green.

## 修复关联

- change: `2026-10-23-calc-cny-efficiency` (archived 2026-10-23)
- verification: calc tests 4/4; `bsim calc` on the case Basis -> `M-1 calc.human_efficiency.v1 = 250000 CNY/person`; `bsim check --gate scenario` PASS; `pnpm test` 330/330; `pnpm verify` 9/9.
- also fixed: `bsim calc` no longer requires every `B-*` value to be numeric; it skips rules/statements/gaps via the shared `numericBasisValues`, matching the scenario gate.
