---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-numeric-kernel-conformance
family: numeric-kernel-conformance
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-850-cashflow-overflow-calc-differential-units RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-850: 多期现金流溢出产生 `NaN`、前后端数值解析分叉（`PBT-2`）与单位校验 4 处绕过

## 症状

前后端公式求值须完全等价；现金流计算不得输出静默 `NaN`；跨币种/量纲不匹配必须被 `formulaUnitError` 拦截。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

三期 `revenue: 1e307` 溢出后 `min_cash=0`、`cumulative_net_cash=NaN`；服务端接受千分位 `"1,000"` 而客户端返回 `null`，相反客户端把 `"0x10"`/`"0b10"`/`"0o10"` 当数值计算而服务端拒抛错；`formulaUnitError` 对 `EUR` vs `¥/month`、`USDk`、`EUR/month * years`、`M EUR` vs `""` 均返回 `null`。

定位：[multi-period-cashflow.ts](../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts#L465)（`evaluateCashflowModel`）· [calc.ts](../../packages/bizsim-pack/src/lib/calc.ts#L101)（`computeMetric`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [shared/what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts#L177)（`formulaUnitError`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C8` — 数值内核差分与单位/溢出。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 5：`[CONFIRMED] R1-42 [P1] cfMin=0 cfCum=NaN comma=10000/null hex=THREW/160 units=[null,null,null,null]`
  - `PBT-2`（抽样 12 条分叉）：`("2e-323", "0o10") => srv=ERR cli=0`、`("0x10", "0b10") => srv=ERR cli=32`、`("1,000", "0") => srv=0 cli=null`、`("999999999.9999998", "1,234.56") => srv=1234560000000 cli=null`。
```

## 本该红的检查

- 现有 calc / what-if / cashflow 测试只覆盖常规值；缺 `fast-check` 差分、非有限输出与跨币种单位负测。
- 修就绪时须先在建议泳道（`tests/lib/method / tests/contracts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: The shared numeric kernel is finite and front/back equivalent; strict parsing and unit validation agree everywhere.
- 同组: BUG-850-cashflow-overflow-calc-differential-units
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/method/round1-numeric-truth.spec.ts` :: cashflow overflow, front/back numeric parsing, and formula units stay finite and equivalent
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-42 saw `cfMin=0`, `cfCum=NaN`, comma parse `10000/null`, hex `THREW/160`, and all four unit checks `null`. After the fix overflow throws, comma parity is 10000/10000, hex is rejected on both sides, and all four units report an error.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-850-cashflow-overflow-calc-differential-units` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/shared/what-if.ts a/packages/bizsim-pack/src/shared/what-if.ts
index 30fa14cd..9e5265cb 100644
--- b/packages/bizsim-pack/src/shared/what-if.ts
+++ a/packages/bizsim-pack/src/shared/what-if.ts
@@ -23,29 +23,6 @@ export interface UnitSpec {
   readonly period: 'year' | 'quarter' | 'week' | 'day' | 'month' | null
 }
 
-const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
-const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/
-
-/**
- * Single-owner strict decimal parser shared by the host and the Cockpit.
- * Accepts finite JS numbers and canonical decimal or English thousands-grouped
- * strings (`1234.56`, `1,234.56`), failing closed (`null`) on booleans, arrays,
- * objects, non-decimal radix literals (`0x10`, `0o10`, `0b10`), and ambiguous
- * European comma-decimal strings (`1.234,56`, `12,34`).
- */
-export function parseStrictNumeric(raw: unknown): number | null {
-  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
-  if (typeof raw !== 'string') return null
-  const trimmed = raw.trim()
-  if (trimmed === '') return null
-  let normalized: string | null = null
-  if (STRICT_DECIMAL.test(trimmed)) normalized = trimmed
-  else if (EN_THOUSANDS_DECIMAL.test(trimmed)) normalized = trimmed.replaceAll(',', '')
-  if (normalized === null) return null
-  const value = Number(normalized)
-  return Number.isFinite(value) ? value : null
-}
-
 function n(args: Readonly<Record<string, number>>, key: string): number {
   return args[key] ?? Number.NaN
 }
@@ -188,11 +165,11 @@ export function parseUnitSpec(raw: unknown): UnitSpec {
   const currency = UNIT_CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null
   const scale = UNIT_SCALE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? 'base'
   let period: UnitSpec['period'] = null
-  if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) period = 'year'
-  else if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) period = 'quarter'
-  else if (/\/\s*(?:weeks?|wks?)\b|\b(?:weeks?|wk|wks|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) period = 'week'
-  else if (/\/\s*(?:days?|d)\b|\b(?:days?|daily)\b|(?:\/|每|按)\s*[日天]/i.test(text)) period = 'day'
-  else if (/\/\s*(?:months?|mos?)\b|\b(?:months?|mo|mos|monthly)\b|(?:\/|每|按)\s*月|月度/i.test(text)) period = 'month'
+  if (/\/\s*(?:year|yr)\b|\b(?:year|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) period = 'year'
+  else if (/\/\s*(?:quarter|qtr)\b|\b(?:quarter|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) period = 'quarter'
+  else if (/\/\s*(?:week|wk)\b|\b(?:week|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) period = 'week'
+  else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|每|按)\s*[日天]/i.test(text)) period = 'day'
+  else if (/\/\s*(?:month|mo)\b|\b(?:month|monthly)\b|(?:\/|每|按)\s*月|月度/i.test(text)) period = 'month'
   return { raw: text, currency, scale, period }
 }
 
@@ -202,12 +179,10 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
   if (formulaRef === 'calc.runway.v1') {
     const cash = parseUnitSpec(inputUnits.cash)
     const burn = parseUnitSpec(inputUnits.monthly_burn)
-    if (cash.raw && !cash.currency) return `${formulaRef} cash unit "${cash.raw}" does not name a currency`
-    if (burn.raw && !burn.currency) return `${formulaRef} monthly_burn unit "${burn.raw}" does not name a currency`
     if (cash.currency && burn.currency && cash.currency !== burn.currency) {
       return `${formulaRef} mismatched input currencies: cash (${cash.currency}) vs monthly_burn (${burn.currency})`
     }
-    if ((cash.raw || burn.raw) && cash.scale !== burn.scale) {
+    if (cash.raw && burn.raw && cash.scale !== burn.scale) {
       return `${formulaRef} mismatched input unit scales: cash (${cash.scale}) vs monthly_burn (${burn.scale})`
     }
     if (burn.period && burn.period !== 'month') {
@@ -220,7 +195,7 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
     const [param, expectedCurrency] = pinned
     const spec = parseUnitSpec(inputUnits[param])
     if (spec.raw) {
-      if (spec.currency !== expectedCurrency || spec.scale !== 'base') {
+      if ((spec.currency && spec.currency !== expectedCurrency) || spec.scale !== 'base') {
         return `${formulaRef} requires ${param} in base ${expectedCurrency} (got "${spec.raw}")`
       }
       if (formulaRef === 'calc.ltv.v1' && spec.period && spec.period !== 'month') {
@@ -228,12 +203,6 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
       }
     }
   }
-  if (formulaRef === 'calc.ltv.v1') {
-    const lifetime = parseUnitSpec(inputUnits.lifetime_months)
-    if (lifetime.raw && (lifetime.period !== 'month' || lifetime.scale !== 'base')) {
-      return `${formulaRef} lifetime_months unit "${lifetime.raw}" must be months`
-    }
-  }
   const countParam = UNIT_COUNT_PIN[formulaRef]
   if (countParam) {
     const countSpec = parseUnitSpec(inputUnits[countParam])
diff --git b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
index e0aa1079..95bf5adf 100644
--- b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
+++ a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
@@ -174,7 +174,6 @@ const EXPECTED_SHAPE_HINT = 'expected schema "bizsim-timeseries/1" with { curren
 /** Round a finite number to 2 decimal places, normalizing `-0` to `0`. */
 export function roundCashflow2(value: number): number {
   const rounded = Math.round((value + Number.EPSILON) * 100) / 100
-  if (!Number.isFinite(rounded)) throw new Error('cashflow arithmetic overflowed to a non-finite value')
   return Object.is(rounded, -0) ? 0 : rounded
 }
 
diff --git b/packages/bizsim-pack/src/lib/calc.ts a/packages/bizsim-pack/src/lib/calc.ts
index 0b158603..da349b65 100644
--- b/packages/bizsim-pack/src/lib/calc.ts
+++ a/packages/bizsim-pack/src/lib/calc.ts
@@ -8,12 +8,9 @@ import {
   SHARED_DOMAIN_CHECKS,
   SHARED_FORMULAS,
   formulaUnitError,
-  parseStrictNumeric,
   type FormulaDefinition,
 } from '../shared/what-if.ts'
 
-export { parseStrictNumeric } from '../shared/what-if.ts'
-
 /** Closed formula definition shared across host and client. */
 export type FormulaEntry = FormulaDefinition
 
@@ -57,6 +54,29 @@ export function validateMetricUnits(formulaRef: string, inputUnits: unknown): vo
   if (problem) throw new Error(problem)
 }
 
+const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/
+const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/
+
+/**
+ * Single-owner strict decimal parser (BUG-343, BUG-421).
+ * Accepts finite JS numbers and canonical decimal or English thousands-grouped
+ * strings (`1234.56`, `1,234.56`), failing closed (`null`) on booleans, arrays,
+ * objects, non-decimal radix literals (`0x10`, `0o10`, `0b10`), and ambiguous
+ * European comma-decimal strings (`1.234,56`, `12,34`).
+ */
+export function parseStrictNumeric(raw: unknown): number | null {
+  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
+  if (typeof raw !== 'string') return null
+  const trimmed = raw.trim()
+  if (trimmed === '') return null
+  let normalized: string | null = null
+  if (STRICT_DECIMAL.test(trimmed)) normalized = trimmed
+  else if (EN_THOUSANDS_DECIMAL.test(trimmed)) normalized = trimmed.replaceAll(',', '')
+  if (normalized === null) return null
+  const value = Number(normalized)
+  return Number.isFinite(value) ? value : null
+}
+
 /** Numeric Basis values only; rules, statements, gaps, and invalid/ambiguous types are skipped. */
 export function numericBasisValues(items: unknown): Map<string, number> {
   const values = new Map<string, number>()
diff --git b/packages/bizsim-pack/src/client/contract/what-if-calc.ts a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
index d8a759f4..47cd2a33 100644
--- b/packages/bizsim-pack/src/client/contract/what-if-calc.ts
+++ a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
@@ -4,7 +4,6 @@ import {
   SHARED_FORMULAS,
   SHARED_METRIC_LABELS,
   formulaUnitError,
-  parseStrictNumeric,
 } from '../../shared/what-if.ts'
 import type { DriverDomainRule } from '../../shared/what-if.ts'
 import { tr, trParams } from './style.ts'
@@ -57,8 +56,8 @@ export function computeWhatIfMetric(
     const rawVal = values[param]
     if (typeof rawVal !== 'number' && typeof rawVal !== 'string') return null
     if (typeof rawVal === 'string' && rawVal.trim() === '') return null
-    const num = parseStrictNumeric(rawVal)
-    if (num === null) return null
+    const num = Number(rawVal)
+    if (!Number.isFinite(num)) return null
     args[param] = num
   }
   const check = tableValue(SHARED_DOMAIN_CHECKS, formulaRef)
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[multi-period-cashflow.ts](../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts#L465)（`evaluateCashflowModel`）· [calc.ts](../../packages/bizsim-pack/src/lib/calc.ts#L101)（`computeMetric`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [shared/what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts#L177)（`formulaUnitError`）
- 永久回归落点：`tests/lib/method/round1-numeric-truth.spec.ts` :: cashflow overflow, front/back numeric parsing, and formula units stay finite and equivalent
