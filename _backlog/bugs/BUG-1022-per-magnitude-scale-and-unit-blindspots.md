---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-whatif-math-parity
---

# BUG-1022: Per-magnitude units parsed as multiplied scale (1000x–1Mx inversion) and `formulaUnitError` blind spots

## 症状

1. 分母语境中的量级词被解析为正向乘法量级（倒置 1,000×–1,000,000×）且 `unitVocabularyError` 放行：
   - `parseUnitSpec('EUR per thousand')` → `{ currency: 'EUR', scale: 'K' }`，`vocabErr = null`
   - `parseUnitSpec('USD/thousand')` → `{ currency: 'USD', scale: 'K' }`，`vocabErr = null`
   - `parseUnitSpec('CNY per million')` → `{ currency: 'CNY', scale: 'M' }`，`vocabErr = null`
   - `parseUnitSpec('EUR / M')` → `{ currency: 'EUR', scale: 'M' }`，`vocabErr = null`
   - `parseUnitSpec('EUR per k customers')` → `{ currency: 'EUR', scale: 'K' }`，`vocabErr = null`
2. `formulaUnitError` 存在多处周期与币种盲区，返回 `null` 误放行：
   - `calc.revenue.v1` `{ customers: 'people', arpu: 'EUR/year' }` → `null`
   - `calc.revenue.v1` `{ customers: 'USD', arpu: 'EUR' }` → `null`
   - `calc.human_efficiency.v1` `{ revenue: 'CNY', headcount: 'CNY' }` → `null`
   - `calc.runway.v1` `{ cash: 'USD', monthly_burn: 'USD' }` → `null`（`monthly_burn` 未标周期仍通过）
   - `calc.runway.v1` `{ cash: 'USD/month', monthly_burn: 'USD/month' }` → `null`（流量单位被接受为存量现金）

## 根因

`packages/bizsim-pack/src/shared/what-if.ts` 中 `MILLION_UNIT_RE` / `THOUSAND_UNIT_RE` / `BILLION_UNIT_RE` 未排除前置 `per` 或 `/` 分母语境；`formulaUnitError` 未对数量型参数（`customers`/`headcount`）拒绝币种、未对 `calc.runway.v1` 的 `cash` 拒绝周期速率、也未校验 `monthly_burn` 必须声明月度或无冲突周期。

边界：`EUR thousand` / `USD million` / `10M EUR` 等正向金额量级仍必须正确识别为 `K`/`M`；`BUG-920` 仅检查残余未知 token，`BUG-949` 仅加固了 `multi-period-cashflow`。

## 复现

调用 `parseUnitSpec`、`unitVocabularyError`、`formulaUnitError` 输入上述用例，均得到症状中所示错误结果（期望：分母语境不得识别为正向 `K`/`M`，冲突/错误的币种与周期组合返回明确错误字符串）。

## 本该红的检查

现有单位门禁测试未包含 `per thousand` / `/million` 分母写法，也未包含 `calc.runway.v1` 存量现金带周期及数量参数带币种的反例。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: rejects per-magnitude denominator scaling and mismatched count/stock units
- 必须保持：`calc.runway.v1` `{ cash: 'USD', monthly_burn: 'USD/month' }` 及正常正向量级单位通过。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`（`MILLION_UNIT_RE`, `THOUSAND_UNIT_RE`, `BILLION_UNIT_RE`, `formulaUnitError`）
- 本轮来源：Round 6 Lane D（differential/boundary testing）。
