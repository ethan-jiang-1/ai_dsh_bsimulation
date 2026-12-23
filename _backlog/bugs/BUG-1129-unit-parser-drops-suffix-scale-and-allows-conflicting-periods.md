---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-unit-validation-gaps
---

# BUG-1129: parseUnitSpec/unitVocabularyError silently drop suffix scale (USDk) and accept USD/USD, EUR/month/year, USD/abc

## 症状

`parseUnitSpec("USDk")` silently returns `{ currency: null, scale: "base", period: null }` with `unitVocabularyError === null` (dropping both currency and 1,000× magnitude); `unitVocabularyError` also returns `null` for `"EUR/month/year"` (silently picks `"year"`), `"USD/abc"` (silently drops period), and `"USD/USD"` (which `normalizeCashflowCurrency("USD/USD")` accepts as `"USD"`!).

## 根因

`packages/bizsim-pack/src/shared/what-if.ts` (`UNIT_CURRENCY_PATTERNS`, `parseUnitSpec`, `unitVocabularyError`) only anchors compact scale prefix before the currency code, uses `if/else if` that silently discards contradictory periods, and does not reject slash-separated currency/unknown period tokens. Boundary: valid `"kUSD/month"`, `"USD/month"`, `"CNY/年"`, `"万元/月"` remain valid.

## 复现

`pnpm exec tsx -e` against live HEAD:
- `parseUnitSpec("USDk")` → `{ raw: "USDk", currency: null, scale: "base", period: null }`, `err: null`
- `parseUnitSpec("EUR/month/year")` → `{ raw: "EUR/month/year", currency: "EUR", scale: "base", period: "year" }`, `err: null`
- `parseUnitSpec("USD/USD")` → `{ raw: "USD/USD", currency: "USD", scale: "base", period: null }`, `err: null`, `normalizeCashflowCurrency("USD/USD")` → `"USD"`
- `parseUnitSpec("USD/abc")` → `{ raw: "USD/abc", currency: "USD", scale: "base", period: null }`, `err: null`

## 本该红的检查

缺少针对复合/后缀量级与冲突周期的 `parseUnitSpec` + `unitVocabularyError` + `normalizeCashflowCurrency` PBT/边界测试。

## 修复编组

- 编组: cluster
- 共同契约: Shared unit parsing and validation (`shared/what-if.ts`, `shared/methods/multi-period-cashflow.ts`) must reject malformed, contradictory, suffix-scaled, flow-on-stock, and wrong-dimension unit specs fail-closed.
- 同组: BUG-1128, BUG-1129

## 修好判据

- 永久回归: tests/lib/run/what-if-units.spec.ts（待修时落测） :: `rejects suffix-scaled USDk, contradictory periods, USD/USD, and unknown period tokens`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts` (`UNIT_CURRENCY_PATTERNS`, `parseUnitSpec`, `unitVocabularyError`)
- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` (`normalizeCashflowCurrency`)
- 来源：Round 7 Coordinator dynamic probe。
