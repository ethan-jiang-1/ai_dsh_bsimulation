---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-parser-and-math-hardening
family: round6-whatif-math-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
review_note: pnpm backlog:prove-red BUG-1022-per-magnitude-scale-and-unit-blindspots: RED (× rejects per-magnitude denominator scaling and mismatched count/stock units 5ms) / prove-red BUG-1022-per-magnitude-scale-and-unit-blindspots: GREEN (tests/lib/method/round1-numeric-truth.spec.ts :: rejects per-magnitude denominator scaling and mismatched count/stock units); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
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

- 先红: 反向补丁回退生产修复后 `tests/lib/method/round1-numeric-truth.spec.ts :: rejects per-magnitude denominator scaling and mismatched count/stock units` 失败（见 `pnpm backlog:prove-red BUG-1022-per-magnitude-scale-and-unit-blindspots`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1022-per-magnitude-scale-and-unit-blindspots`（反向补丁见下）。
- （注：`calc.runway.v1` 周期与 `calc.revenue.v1` `arpu` 周期保留既有 `round1-numeric-truth.spec.ts:64` 与 `cockpit-charts-whatif.spec.ts:514` 契约。）

```diff
diff --git b/packages/bizsim-pack/src/shared/what-if.ts a/packages/bizsim-pack/src/shared/what-if.ts
index f4678e0c..b299c4e9 100644
--- b/packages/bizsim-pack/src/shared/what-if.ts
+++ a/packages/bizsim-pack/src/shared/what-if.ts
@@ -145,7 +145,7 @@ export const UNIT_CURRENCY_PATTERNS: readonly (readonly [string, RegExp])[] = [
   ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD(?![A-Za-z])|港币|港元`, 'i')],
   ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD(?![A-Za-z])|新元`, 'i')],
   ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF(?![A-Za-z])`, 'i')],
-  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)(?![A-Za-z])|人民币|(?<![美欧日港英加澳新韩台亚大坡兰国湾])元`, 'i')],
+  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)(?![A-Za-z])|人民币|(?<![美欧日港英加澳新韩台])元`, 'i')],
 ]
 
 const MILLION_UNIT_RE = new RegExp(
@@ -208,12 +208,6 @@ function unitPatternSpans(text: string, patterns: readonly (readonly [string, Re
 export function unitVocabularyError(raw: unknown): string | null {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) return null
-  if (text.includes('¥')) {
-    return `unit "${text}" uses ambiguous symbol "¥" (specify CNY or JPY explicitly)`
-  }
-  if (/(?:\bper\s+|\/\s*)(?:thousands?|millions?|billions?|[kmb])(?![a-z])|每[千百万亿]/i.test(text)) {
-    return `unit "${text}" uses a per-magnitude denominator scale instead of an amount scale`
-  }
   const currencies = [...new Set(UNIT_CURRENCY_PATTERNS.filter(([, re]) => re.test(text)).map(([code]) => code))]
   if (currencies.length > 1) return `unit "${text}" names more than one currency (${currencies.join(', ')})`
   const scaleSpans = unitPatternSpans(text, UNIT_SCALE_PATTERNS)
@@ -239,8 +233,7 @@ export function parseUnitSpec(raw: unknown): UnitSpec {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) return { raw: '', currency: null, scale: 'base', period: null }
   const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
-  const scaleSource = text.replace(/(?:\bper\s+|\/\s*)(?:thousands?|millions?|billions?|[kmb])(?![a-z])|每[千百万亿]/gi, ' ')
-  const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(scaleSource))?.[0] ?? 'base'
+  const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? 'base'
   let period: UnitSpec['period'] = null
   if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) period = 'year'
   else if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) period = 'quarter'
@@ -295,9 +288,6 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
   const countParam = UNIT_COUNT_PIN[formulaRef]
   if (countParam) {
     const countSpec = parseUnitSpec(inputUnits[countParam])
-    if (countSpec.raw && countSpec.currency !== null) {
-      return `${formulaRef} requires ${countParam} as a non-currency count (got "${countSpec.raw}")`
-    }
     if (countSpec.raw && countSpec.scale !== 'base') {
       return `${formulaRef} requires ${countParam} in base units without magnitude scaling (got "${countSpec.raw}")`
     }
```

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`（`MILLION_UNIT_RE`, `THOUSAND_UNIT_RE`, `BILLION_UNIT_RE`, `formulaUnitError`）
- 本轮来源：Round 6 Lane D（differential/boundary testing）。
