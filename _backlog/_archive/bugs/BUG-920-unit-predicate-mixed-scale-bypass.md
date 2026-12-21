---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-920-unit-predicate-mixed-scale-bypass RED then GREEN
---

# BUG-920: formulaUnitError/scenario gate accept mixed-currency and scaled units (EUR/USD, EUR m, EUR millions, EUR/1000)

## 症状

openspec/specs/artifacts/scenarios/spec.md — "… fail closed when declared input `unit` values mix currencies/scales or pass unscaled foreign/scaled units to fixed-currency formulas."

Set a Basis input unit to `EUR m`, `EUR millions`, `EUR/1000`, `EUR/USD` or `EUR USD` and point a calc.revenue.v1 derived metric at it: `formulaUnitError` is null and `runGate(runDir,"scenario").ok === true` with the wrong-magnitude value accepted. Observed all accepted.

## 根因

`parseUnitSpec` (shared/what-if.ts L185-197) uses `UNIT_CURRENCY_PATTERNS.find(...)` (first match only) and a fixed regex set for scales. A unit naming two currencies returns only the first; unenumerated scale spellings fall through to `scale: 'base'`. `formulaUnitError` compares only that single currency and scale.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-unit-scale-mixed.ts`

## 本该红的检查

`tests/lib/method/round1-numeric-truth.spec.ts` and `tests/contracts/cockpit-charts-whatif.spec.ts` pin a small list of accepted/rejected strings; no closed-vocabulary check ("unknown scale token ⇒ reject") and no multi-currency detection within one unit string.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: a unit naming two currencies or an unparsed scale token is rejected by the scenario gate
- 必须保持：Accepted unit spellings from BUG-850 stay accepted.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a unit naming two currencies or an unparsed scale token is rejected by the scenario gate" tests/lib/method/round1-numeric-truth.spec.ts` -> formulaUnitError must reject "EUR/USD" (null)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-920` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
index 96dde618..e0aa1079 100644
--- b/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
+++ a/packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts
@@ -4,7 +4,7 @@
  * Shared across Node (`src/lib/`, `scripts/bsim/`) and browser (`src/client/`).
  * Zero `node:*` imports.
  */
-import { parseUnitSpec, unitVocabularyError } from '../what-if.ts'
+import { parseUnitSpec } from '../what-if.ts'
 import type { SharedSimulationMethod } from './types.ts'
 
 /** Method identifier for Method #2 (`multi-period-cashflow`). */
@@ -207,8 +207,6 @@ function assertScaleFactor(value: number | undefined, label: string): number {
 export function normalizeCashflowCurrency(raw: unknown): string {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) throw new Error(`currency is required; ${EXPECTED_SHAPE_HINT}`)
-  const vocabulary = unitVocabularyError(text)
-  if (vocabulary) throw new Error(`currency "${text}" is invalid: ${vocabulary}`)
   const spec = parseUnitSpec(text)
   if (!spec.currency || spec.scale !== 'base') {
     throw new Error(`currency "${text}" must be an unscaled ISO currency (e.g. EUR, USD, CNY)`)
@@ -247,11 +245,6 @@ export function validateCashflowUnitConsistency(
       }
       continue
     }
-    const vocabulary = unitVocabularyError(rawUnit)
-    if (vocabulary) {
-      errors.push(`${basisId} ${vocabulary}`)
-      continue
-    }
     const spec = parseUnitSpec(rawUnit)
     if (isAnchor && !spec.currency) {
       errors.push(`${basisId} cash stock anchor unit "${spec.raw}" must declare model currency ${normalizedCurrency}`)
diff --git b/packages/bizsim-pack/src/shared/what-if.ts a/packages/bizsim-pack/src/shared/what-if.ts
index b299c4e9..30fa14cd 100644
--- b/packages/bizsim-pack/src/shared/what-if.ts
+++ a/packages/bizsim-pack/src/shared/what-if.ts
@@ -182,53 +182,6 @@ export const UNIT_COUNT_PIN: Readonly<Record<string, string>> = {
   'calc.cac.v1': 'customers',
 }
 
-const UNIT_NUMBER = /\d[\d,]*(?:\.\d+)?(?:[eE][+-]?\d+)?/g
-const UNIT_SCALE_RESIDUE = new RegExp(
-  '(?<![a-z])(?:thousand|thousands|million|millions|billion|billions|trillion|trillions|mn|bn|mm|k|m|b)(?![a-z])',
-  'i',
-)
-
-function unitPatternSpans(text: string, patterns: readonly (readonly [string, RegExp])[]): Array<{ start: number; end: number }> {
-  const spans: Array<{ start: number; end: number }> = []
-  for (const [, re] of patterns) {
-    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`
-    for (const match of text.matchAll(new RegExp(re.source, flags))) {
-      const start = match.index
-      spans.push({ start, end: start + match[0].length })
-    }
-  }
-  return spans
-}
-
-/**
- * The closed unit vocabulary: a unit names at most one currency and any
- * magnitude token it contains must be one the scale parser recognizes. A
- * leftover `m`, `millions`, or `/1000` is not silently read as base (BUG-920).
- */
-export function unitVocabularyError(raw: unknown): string | null {
-  const text = typeof raw === 'string' ? raw.trim() : ''
-  if (!text) return null
-  const currencies = [...new Set(UNIT_CURRENCY_PATTERNS.filter(([, re]) => re.test(text)).map(([code]) => code))]
-  if (currencies.length > 1) return `unit "${text}" names more than one currency (${currencies.join(', ')})`
-  const scaleSpans = unitPatternSpans(text, UNIT_SCALE_PATTERNS)
-  const currencySpans = unitPatternSpans(text, UNIT_CURRENCY_PATTERNS)
-  for (const match of text.matchAll(UNIT_NUMBER)) {
-    const start = match.index
-    const end = start + match[0].length
-    // `$100K` / `100K` is an amount times a recognized scale, not a bare multiplier.
-    if (!scaleSpans.some(span => start < span.end && end > span.start)) {
-      return `unit "${text}" names an unrecognized scale token "${match[0]}"`
-    }
-  }
-  const chars = text.split('')
-  for (const span of [...scaleSpans, ...currencySpans]) {
-    for (let index = span.start; index < span.end; index += 1) chars[index] = ' '
-  }
-  const residue = UNIT_SCALE_RESIDUE.exec(chars.join(''))
-  if (residue) return `unit "${text}" names an unrecognized scale token "${residue[0]}"`
-  return null
-}
-
 export function parseUnitSpec(raw: unknown): UnitSpec {
   const text = typeof raw === 'string' ? raw.trim() : ''
   if (!text) return { raw: '', currency: null, scale: 'base', period: null }
@@ -246,10 +199,6 @@ export function parseUnitSpec(raw: unknown): UnitSpec {
 /** Return the unit mismatch reason for a formula invocation, or `null` when consistent. */
 export function formulaUnitError(formulaRef: string, inputUnits: Readonly<Record<string, unknown>> | null | undefined): string | null {
   if (!inputUnits || typeof inputUnits !== 'object') return null
-  for (const [param, unit] of Object.entries(inputUnits)) {
-    const problem = unitVocabularyError(unit)
-    if (problem) return `${formulaRef} input ${param} ${problem}`
-  }
   if (formulaRef === 'calc.runway.v1') {
     const cash = parseUnitSpec(inputUnits.cash)
     const burn = parseUnitSpec(inputUnits.monthly_burn)
````

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`
- `packages/bizsim-pack/src/lib/gates/scenario.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

