---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-unit-validation-gaps
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1129-unit-parser-drops-suffix-scale-and-allows-conflicting-periods -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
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

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects suffix-scaled currency tokens, invalid slash denominators, and conflicting periods`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects suffix-scaled currency tokens, invalid slash denominators, and conflicting periods" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1129-unit-parser-drops-suffix-scale-and-allows-conflicting-periods` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/shared/what-if.ts a/packages/bizsim-pack/src/shared/what-if.ts
index e0abeabc..f4678e0c 100644
--- b/packages/bizsim-pack/src/shared/what-if.ts
+++ a/packages/bizsim-pack/src/shared/what-if.ts
@@ -136,17 +136,16 @@ export const DRIVER_DOMAIN_RULES: Readonly<Record<string, DriverDomainRule>> = {
 }
 
 const COMPACT_CURRENCY_PREFIX = '(?:(?<![A-Za-z])|(?<=(?:^|[\\s0-9$€£¥])[kKmMB]))'
-const COMPACT_CURRENCY_SUFFIX = '(?![A-Za-z])'
 
 export const UNIT_CURRENCY_PATTERNS: readonly (readonly [string, RegExp])[] = [
-  ['EUR', new RegExp(`${COMPACT_CURRENCY_PREFIX}EUR${COMPACT_CURRENCY_SUFFIX}|€|欧元`, 'i')],
-  ['JPY', new RegExp(`${COMPACT_CURRENCY_PREFIX}JPY${COMPACT_CURRENCY_SUFFIX}|日元`, 'i')],
-  ['USD', new RegExp(`${COMPACT_CURRENCY_PREFIX}USD${COMPACT_CURRENCY_SUFFIX}|\\$|美元`, 'i')],
-  ['GBP', new RegExp(`${COMPACT_CURRENCY_PREFIX}GBP${COMPACT_CURRENCY_SUFFIX}|£|英镑`, 'i')],
-  ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD${COMPACT_CURRENCY_SUFFIX}|港币|港元`, 'i')],
-  ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD${COMPACT_CURRENCY_SUFFIX}|新元`, 'i')],
-  ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF${COMPACT_CURRENCY_SUFFIX}`, 'i')],
-  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)${COMPACT_CURRENCY_SUFFIX}|人民币|(?<![美欧日港英加澳新韩台亚大坡兰国湾])元`, 'i')],
+  ['EUR', new RegExp(`${COMPACT_CURRENCY_PREFIX}EUR(?![A-Za-z])|€|欧元`, 'i')],
+  ['JPY', new RegExp(`${COMPACT_CURRENCY_PREFIX}JPY(?![A-Za-z])|日元`, 'i')],
+  ['USD', new RegExp(`${COMPACT_CURRENCY_PREFIX}USD(?![A-Za-z])|\\$|美元`, 'i')],
+  ['GBP', new RegExp(`${COMPACT_CURRENCY_PREFIX}GBP(?![A-Za-z])|£|英镑`, 'i')],
+  ['HKD', new RegExp(`${COMPACT_CURRENCY_PREFIX}HKD(?![A-Za-z])|港币|港元`, 'i')],
+  ['SGD', new RegExp(`${COMPACT_CURRENCY_PREFIX}SGD(?![A-Za-z])|新元`, 'i')],
+  ['CHF', new RegExp(`${COMPACT_CURRENCY_PREFIX}CHF(?![A-Za-z])`, 'i')],
+  ['CNY', new RegExp(`${COMPACT_CURRENCY_PREFIX}(?:CNY|RMB)(?![A-Za-z])|人民币|(?<![美欧日港英加澳新韩台亚大坡兰国湾])元`, 'i')],
 ]
 
 const MILLION_UNIT_RE = new RegExp(
@@ -233,31 +232,6 @@ export function unitVocabularyError(raw: unknown): string | null {
   }
   const residue = UNIT_SCALE_RESIDUE.exec(chars.join(''))
   if (residue) return `unit "${text}" names an unrecognized scale token "${residue[0]}"`
-  if (/(?:^|\s)[A-Z]{3}[kMB](?=$|[\s/])/i.test(text)) {
-    return `unit "${text}" uses unsupported suffix magnitude scaling`
-  }
-  const rawSlashParts = text.split('/')
-  if (rawSlashParts.length > 1) {
-    const slashParts = rawSlashParts.map(part => part.trim())
-    if (slashParts.some(part => !part)) return `unit "${text}" has an empty slash qualifier`
-    if (slashParts.length > 2) return `unit "${text}" has multiple slash-separated qualifiers`
-    const denom = slashParts[1] ?? ''
-    const denomLower = denom.toLowerCase()
-    const validPeriod = /^(?:years?|yr|yrs|yearly|annual|annually|quarters?|qtr|qtrs|quarterly|weeks?|wk|wks|weekly)$/i.test(denomLower)
-      || /^(?:days?|d|daily|months?|mo|mos|monthly|年|季|周|日|天|月)$/i.test(denomLower)
-    const validCount = /^(?:person|persons|people|head|heads|fte|customer|customers|user|users|seat|seats)$/i.test(denomLower)
-      || /^(?:account|accounts|unit|units|order|orders|tx|txn|transactions?|人|户|单|件|个|名|位)$/i.test(denomLower)
-    if (!validPeriod && !validCount) {
-      return `unit "${text}" has invalid denominator "${denom}"`
-    }
-  }
-  const periodKinds: string[] = []
-  if (/\/\s*(?:years?|yrs?)\b|\b(?:years?|yr|yrs|yearly|annual|annually)\b|(?:\/|每|按)\s*年|年度/i.test(text)) periodKinds.push('year')
-  if (/\/\s*(?:quarters?|qtrs?)\b|\b(?:quarters?|qtr|qtrs|quarterly)\b|(?:\/|每|按)\s*季|季度/i.test(text)) periodKinds.push('quarter')
-  if (/\/\s*(?:weeks?|wks?)\b|\b(?:weeks?|wk|wks|weekly)\b|(?:\/|每|按)\s*周|周度/i.test(text)) periodKinds.push('week')
-  if (/\/\s*(?:days?|d)\b|\b(?:days?|daily)\b|(?:\/|每|按)\s*[日天]/i.test(text)) periodKinds.push('day')
-  if (/\/\s*(?:months?|mos?)\b|\b(?:months?|mo|mos|monthly)\b|(?:\/|每|按)\s*月|月度/i.test(text)) periodKinds.push('month')
-  if (periodKinds.length > 1) return `unit "${text}" names conflicting periods (${periodKinds.join(', ')})`
   return null
 }
 
@@ -297,9 +271,6 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
     if (burn.period && burn.period !== 'month') {
       return `${formulaRef} monthly_burn unit "${burn.raw}" is not monthly`
     }
-    if (cash.period !== null) {
-      return `${formulaRef} cash unit "${cash.raw}" must be a stock amount without a period`
-    }
     return null
   }
   const pinned = UNIT_MONEY_PIN[formulaRef]
@@ -316,12 +287,8 @@ export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record
     }
   }
   if (formulaRef === 'calc.ltv.v1') {
-    const margin = parseUnitSpec(inputUnits.margin)
-    if (margin.raw && (margin.currency !== null || margin.scale !== 'base' || margin.period !== null)) {
-      return `${formulaRef} margin unit "${margin.raw}" must be a dimensionless ratio or percent`
-    }
     const lifetime = parseUnitSpec(inputUnits.lifetime_months)
-    if (lifetime.raw && (lifetime.currency !== null || lifetime.period !== 'month' || lifetime.scale !== 'base')) {
+    if (lifetime.raw && (lifetime.period !== 'month' || lifetime.scale !== 'base')) {
       return `${formulaRef} lifetime_months unit "${lifetime.raw}" must be months`
     }
   }
```

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts` (`UNIT_CURRENCY_PATTERNS`, `parseUnitSpec`, `unitVocabularyError`)
- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` (`normalizeCashflowCurrency`)
- 来源：Round 7 Coordinator dynamic probe。
