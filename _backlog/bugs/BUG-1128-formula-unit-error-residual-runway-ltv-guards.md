---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-unit-validation-gaps
---

# BUG-1128: formulaUnitError still accepts flow-rate cash in runway and currency on ltv margin/lifetime_months (BUG-1022 residual)

## 症状

Even after Round 6 `BUG-1022`, `formulaUnitError("calc.runway.v1", { cash: "USD/month", monthly_burn: "USD/month" })` and `cash: "EUR/year"` STILL return `null` (flow rate accepted as stock cash), and `calc.ltv.v1` accepts `margin: "EUR"` (currency on dimensionless ratio) and `lifetime_months: "EUR/month"` (currency on duration).

## 根因

`packages/bizsim-pack/src/shared/what-if.ts` (`formulaUnitError`) never checks `cash.period !== null`, never validates `margin` is dimensionless (no currency/scale/period), and never checks `lifetime.currency === null`. Boundary: `{ cash: "USD", monthly_burn: "USD/month" }` and `{ arpu: "EUR/month", margin: "%", lifetime_months: "months" }` stay valid.

## 复现

`pnpm exec tsx -e` against live HEAD:
- `formulaUnitError("calc.runway.v1", { cash: "USD/month", monthly_burn: "USD/month" })` → `null`
- `formulaUnitError("calc.runway.v1", { cash: "EUR/year", monthly_burn: "EUR/month" })` → `null`
- `formulaUnitError("calc.ltv.v1", { arpu: "EUR", margin: "EUR", lifetime_months: "months" })` → `null`
- `formulaUnitError("calc.ltv.v1", { arpu: "EUR", margin: "ratio", lifetime_months: "EUR/month" })` → `null`

## 本该红的检查

Round 6 `BUG-1022` 缺少三臂证明与完整负向矩阵，漏掉了 `cash.period`、`margin` 维度及 `lifetime_months.currency` 检查。

## 修复编组

- 编组: cluster
- 共同契约: Shared unit parsing and validation (`shared/what-if.ts`, `shared/methods/multi-period-cashflow.ts`) must reject malformed, contradictory, suffix-scaled, flow-on-stock, and wrong-dimension unit specs fail-closed.
- 同组: BUG-1128, BUG-1129

## 修好判据

- 永久回归: tests/lib/run/what-if-units.spec.ts（待修时落测） :: `rejects flow-rate runway cash and currency-tagged ltv margin or lifetime_months`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts` (`formulaUnitError`)
- 关联：Round 6 `BUG-1022` 未收口残留。
- 来源：Round 7 Coordinator dynamic probe（RE-31 三臂证明复检）。
