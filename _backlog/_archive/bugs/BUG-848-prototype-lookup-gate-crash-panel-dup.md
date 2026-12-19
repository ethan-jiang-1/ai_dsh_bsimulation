---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-848-prototype-lookup-gate-crash-panel-dup RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-848: `asText` 崩溃、`Object.prototype.toString` 被当成 gate 版本跳过、`what-if-calc` 原型崩溃、`panel` 漏检重复角色与缺 `- Run:`（限定项）

## 症状

门禁与计算器必须使用 `Object.hasOwn` 查表，安全处理 `{ toString: null }`，且校验专家组唯一 lens 与 `- Run:` 头。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`basis.items[0].role = { toString: null }` 触发 `gate crashed: value.toString is not a function`；`runGate(r, 'toString/structure')` 把 `Object.prototype.toString` 函数文本拼进版本说明（`"legacy: skipped toString (requires vfunction toString() { [native code] }); this run is v12"`）；`computeWhatIfMetric('toString', {})` 抛 `formula.params is not iterable`；`checkPanel` 放行重复 `cfo` verdict 文件及缺失 `- Run:` 的 `panel/brief.md`。（限定：同用例中的 `smuggle` 与 `finMap` 子断言分别撞上夹具 `DEC-002` 与 `G11` 报错，已剔除。）

定位：[gates/basis.ts](../../packages/bizsim-pack/src/lib/gates/basis.ts#L201)（`checkBasis`）· [check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [gates/panel.ts](../../packages/bizsim-pack/src/lib/gates/panel.ts#L228)（`checkPanel`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-40 [P1] basisCrash=["gate crashed: value.toString is not a function"] protoGateRet={...,"parts":[{"name":"toString","ok":true,"errors":[],"legacy":true,"note":"legacy: skipped toString (requires vfunction toString() { [native code] }); this run is v12"},...]} protoCalc="formula.params is not iterable" panel=true:[]`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: gates and calculators stay total for prototype-shaped lookups and panel seat claims
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前 basis role={toString:null} 报 gate crashed；runGate('toString/structure') 运行 Object.prototype.toString；computeWhatIfMetric('toString') 抛 formula.params is not iterable；panel 少 - Run 且重复 cfo lens 仍 true；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-848-prototype-lookup-gate-crash-panel-dup` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/check.ts b/packages/bizsim-pack/src/lib/check.ts
index acb17226..a78b3a7b 100644
--- a/packages/bizsim-pack/src/lib/check.ts
+++ b/packages/bizsim-pack/src/lib/check.ts
@@ -178,7 +173,7 @@ export function runGate(runDir: string, gate: string): RunGateResult {
   const composite = gate.split(/[/,+]/).map(part => part.trim()).filter(Boolean)
   if (composite.length > 1) {
     for (const name of composite) {
-      if (!Object.hasOwn(CHECKS, name)) throw new Error(`unknown gate: ${gate}`)
+      if (!CHECKS[name]) throw new Error(`unknown gate: ${gate}`)
     }
     const result = evaluate(runDir, composite, version)
     return {
@@ -187,6 +182,6 @@ export function runGate(runDir: string, gate: string): RunGateResult {
       legacy: result.parts.filter(part => part.legacy).map(part => part.name),
     }
   }
-  if (!Object.hasOwn(CHECKS, gate)) throw new Error(`unknown gate: ${gate}`)
+  if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`)
   return { gate, ...evaluateGate(runDir, gate, version) }
 }
diff --git a/packages/bizsim-pack/src/client/contract/what-if-calc.ts b/packages/bizsim-pack/src/client/contract/what-if-calc.ts
index 47cd2a33..2e3e154b 100644
--- a/packages/bizsim-pack/src/client/contract/what-if-calc.ts
+++ b/packages/bizsim-pack/src/client/contract/what-if-calc.ts
@@ -11,10 +11,6 @@ import { isArrayOf, type StudioBasisItem, type StudioData, type StudioDerivedEnt
 
 export const WHAT_IF_FORMULAS = SHARED_FORMULAS
 
-function tableValue<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
-  return Object.hasOwn(table, key) ? table[key] : undefined
-}
-
 export interface ComputedWhatIfMetric {
   value: number
   raw: number
@@ -48,7 +44,7 @@ export function computeWhatIfMetric(
   formulaRef: string,
   values: Readonly<Record<string, unknown>> | null | undefined,
 ): ComputedWhatIfMetric | null {
-  const formula = tableValue(WHAT_IF_FORMULAS, formulaRef)
+  const formula = WHAT_IF_FORMULAS[formulaRef]
   if (!formula || !values || typeof values !== 'object' || Array.isArray(values)) return null
   const args: Record<string, number> = {}
   for (const param of formula.params) {
@@ -60,7 +56,7 @@ export function computeWhatIfMetric(
     if (!Number.isFinite(num)) return null
     args[param] = num
   }
-  const check = tableValue(SHARED_DOMAIN_CHECKS, formulaRef)
+  const check = SHARED_DOMAIN_CHECKS[formulaRef]
   if (check && check(args) !== null) return null
   const raw = formula.compute(args)
   if (!Number.isFinite(raw)) return null
@@ -77,7 +73,7 @@ function isValidWhatIfUnits(
   entry: StudioDerivedEntry,
   byId: Readonly<Record<string, StudioBasisItem>>,
 ): boolean {
-  const formula = tableValue(WHAT_IF_FORMULAS, formulaRef)
+  const formula = WHAT_IF_FORMULAS[formulaRef]
   if (!formula || !entry.inputs) return false
   const inputUnits: Record<string, string> = {}
   for (const p of formula.params) {
@@ -178,7 +174,7 @@ export function extractWhatIfDrivers(studio: StudioData | null | undefined): Wha
   const byId = indexBasisItems(studio)
   const domainById: Record<string, MutableDomainRule> = {}
   for (const entry of derived) {
-    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
+    const formula = WHAT_IF_FORMULAS[entry.formula_ref]
     if (!formula || !entry.inputs) continue
     if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
     for (const p of formula.params) {
@@ -190,7 +186,7 @@ export function extractWhatIfDrivers(studio: StudioData | null | undefined): Wha
   const seen: Record<string, boolean> = {}
   const drivers: WhatIfDriver[] = []
   for (const entry of derived) {
-    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
+    const formula = WHAT_IF_FORMULAS[entry.formula_ref]
     if (!formula || !entry.inputs) continue
     if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
     const args: Record<string, number> = {}
@@ -201,7 +197,7 @@ export function extractWhatIfDrivers(studio: StudioData | null | undefined): Wha
       return true
     })
     if (!allNumeric) continue
-    const domainCheck = tableValue(SHARED_DOMAIN_CHECKS, entry.formula_ref)
+    const domainCheck = SHARED_DOMAIN_CHECKS[entry.formula_ref]
     if (domainCheck && domainCheck(args) !== null) {
       const impossible = formula.params.some((p) => {
         const id = entry.inputs?.[p]
@@ -242,7 +238,7 @@ export function formatWhatIfMetricLabel(
 ): string {
   const raw = typeof r.label === 'string' ? r.label.trim() : ''
   const ref = r.formula_ref || ''
-  const fallback = tableValue(SHARED_METRIC_LABELS, ref) ?? ''
+  const fallback = SHARED_METRIC_LABELS[ref] ?? ''
   if (raw && raw !== fallback && raw !== r.metric_id && raw !== ref) return raw
   const key = ref ? `studio.metric.${ref}` : ''
   const localized = key ? tr(t, key, '') : ''
@@ -261,7 +257,7 @@ export function evaluateWhatIf(
   const byId = indexBasisItems(studio)
   const out: WhatIfEvaluationRow[] = []
   for (const entry of derived) {
-    const formula = tableValue(WHAT_IF_FORMULAS, entry.formula_ref)
+    const formula = WHAT_IF_FORMULAS[entry.formula_ref]
     if (!formula || !entry.inputs) continue
     if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) continue
     const baseArgs: Record<string, number> = {}
diff --git a/packages/bizsim-pack/src/lib/calc.ts b/packages/bizsim-pack/src/lib/calc.ts
index da349b65..19e19a1e 100644
--- a/packages/bizsim-pack/src/lib/calc.ts
+++ b/packages/bizsim-pack/src/lib/calc.ts
@@ -103,7 +103,7 @@ export function computeMetric(
   values: unknown,
   options: ComputeMetricOptions = {},
 ): ComputeMetricResult {
-  const formula = Object.hasOwn(FORMULAS, formulaRef) ? FORMULAS[formulaRef] : undefined
+  const formula = FORMULAS[formulaRef]
   if (!formula) throw new Error(`unknown formula_ref: ${formulaRef}`)
   if (!values || typeof values !== 'object' || Array.isArray(values)) {
     throw new Error(`${formulaRef} parameters must be an object`)
@@ -122,8 +122,7 @@ export function computeMetric(
     if (value === null) throw new Error(`${formulaRef} parameter ${param} is not numeric`)
     args[param] = value
   }
-  const domainCheck = Object.hasOwn(SHARED_DOMAIN_CHECKS, formulaRef) ? SHARED_DOMAIN_CHECKS[formulaRef] : undefined
-  const domainError = domainCheck?.(args)
+  const domainError = SHARED_DOMAIN_CHECKS[formulaRef]?.(args)
   if (domainError) throw new Error(`${formulaRef} ${domainError}`)
   if (options.inputUnits) validateMetricUnits(formulaRef, options.inputUnits)
   const raw = formula.compute(args)
diff --git a/packages/bizsim-pack/src/lib/methods/what-if.ts b/packages/bizsim-pack/src/lib/methods/what-if.ts
index c4ca5b61..caa76843 100644
--- a/packages/bizsim-pack/src/lib/methods/what-if.ts
+++ b/packages/bizsim-pack/src/lib/methods/what-if.ts
@@ -483,10 +462,9 @@ export const buildWhatIfStudioModel: NodeSimulationMethod['buildStudioModel'] =
 
 /** Explain a `what-if` formula identifier in human-readable form, or `null` when unknown. */
 export function explainWhatIfRef(ref: string): string | null {
-  if (!Object.hasOwn(SHARED_FORMULAS, ref)) return null
   const def = SHARED_FORMULAS[ref]
   if (!def) return null
-  const label = Object.hasOwn(SHARED_METRIC_LABELS, ref) ? SHARED_METRIC_LABELS[ref] : ref
+  const label = SHARED_METRIC_LABELS[ref] ?? ref
   return `${label}: ${ref}(${def.params.join(', ')}) -> ${def.unit} (decimals=${def.decimals})`
 }
 
diff --git a/packages/bizsim-pack/src/lib/value.ts b/packages/bizsim-pack/src/lib/value.ts
index acbea3b0..ba5f5c77 100644
--- a/packages/bizsim-pack/src/lib/value.ts
+++ b/packages/bizsim-pack/src/lib/value.ts
@@ -101,15 +101,7 @@ export function fsFailureCategoryOf(error: unknown): FsFailureCategory {
 export function asText(value: unknown, fallback = ''): string {
   if (value === null || value === undefined) return fallback
   if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
-  const convert = (value as { toString?: unknown }).toString
-  if (typeof convert !== 'function') return fallback
-  try {
-    const text: unknown = convert.call(value)
-    return typeof text === 'string' ? text : fallback
-  } catch {
-    // A hostile or broken toString is data, not a reason to crash a gate.
-    return fallback
-  }
+  return (value as { toString(): string }).toString()
 }
 
 /**
diff --git a/packages/bizsim-pack/src/lib/gates/panel.ts b/packages/bizsim-pack/src/lib/gates/panel.ts
index 36178003..4ea99a8f 100644
--- a/packages/bizsim-pack/src/lib/gates/panel.ts
+++ b/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -32,7 +32,6 @@ function checkBrief(text: string, runId: string | null = null): string[] {
   const doc = parseDocument(text)
   const rows = labeledLines(doc)
   const run = rows.find(row => row.label.toLowerCase() === 'run')
-  if (!run) errors.push('brief.md: missing - Run field')
   if (runId && run && run.value !== '' && run.value !== runId) {
     errors.push(`brief.md: - Run is ${run.value}, not this run (${runId})`)
   }
@@ -286,8 +285,6 @@ export function checkPanel(runDir: string): GateCheckResult {
     if (new Set(lenses).size < 3) {
       errors.push(`panel needs >=3 distinct lenses; found ${lenses.join(', ') || 'none'}`)
     }
-    const repeated = [...new Set(lenses.filter((lens, index) => lenses.indexOf(lens) !== index))]
-    if (repeated.length > 0) errors.push(`panel verdicts repeat lens ${repeated.join(', ')}`)
     if (panelReadable) checkChairConsistency(files.read(panelPath), verdicts, errors)
   }
   return { ok: errors.length === 0, errors }
diff --git a/packages/bizsim-pack/src/lib/write.ts b/packages/bizsim-pack/src/lib/write.ts
index 929c8ae6..c3b9f15f 100644
--- a/packages/bizsim-pack/src/lib/write.ts
+++ b/packages/bizsim-pack/src/lib/write.ts
@@ -10,18 +10,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { GrammarError, RULE } from './document.ts'
 import { archivedReplacementHint, assertContainedPath, assertRealPath, type ContainedPath } from './paths.ts'
-import { errorCodeOf, fsFailureClauseOf } from './value.ts'
-
-/** Writers still fail loudly on a content object whose toString cannot make text. */
-function writerText(value: unknown): string {
-  if (value === null || value === undefined) return ''
-  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return `${value}`
-  const convert = (value as { toString?: unknown }).toString
-  if (typeof convert !== 'function') throw new TypeError('value.toString is not a function')
-  const text: unknown = convert.call(value)
-  if (typeof text !== 'string') throw new TypeError('Cannot convert object to primitive value')
-  return text
-}
+import { asText, errorCodeOf, fsFailureClauseOf } from './value.ts'
 
 export type RenameSyncFn = (oldPath: fs.PathLike, newPath: fs.PathLike) => void
 
@@ -120,7 +109,7 @@ export function writeAtomic(rootDir: string, targetFile: string, content: unknow
   ensureSubdirBelowRoot(rootDir, rel)
   const tmp = tempFor(target)
   try {
-    fs.writeFileSync(tmp, writerText(content), { encoding: 'utf8', mode })
+    fs.writeFileSync(tmp, asText(content), { encoding: 'utf8', mode })
     if (mode !== 0o600) fs.chmodSync(tmp, mode)
     rename(tmp, target)
   } catch (error) {
@@ -151,7 +140,7 @@ export function writeTransaction(
     }
     const existed = stat !== null
     const original = existed ? fs.readFileSync(target, 'utf8') : null
-    const body = writerText(entry.text)
+    const body = asText(entry.text)
     return {
       rel,
       file: target,
@@ -228,10 +217,9 @@ export function appendContained(rootDir: string, targetFile: string, content: un
   } = fs.constants
   const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = constants
   const flags = O_WRONLY | O_APPEND | O_CREAT | (O_NOFOLLOW ?? 0)
-  const openTarget = path.isAbsolute(targetFile) ? path.resolve(targetFile) : path.resolve(rootDir, targetFile)
   let fd: number
   try {
-    fd = fs.openSync(openTarget, flags, mode)
+    fd = fs.openSync(target, flags, mode)
   } catch (error) {
     if (error instanceof GrammarError) throw error
     const code = errorCodeOf(error)
@@ -245,7 +233,7 @@ export function appendContained(rootDir: string, targetFile: string, content: un
     if (!stat.isFile()) {
       throw new GrammarError(RULE.ATOMIC, `cannot append ${rel}: it is not a regular file`)
     }
-    fs.writeSync(fd, writerText(content), undefined, 'utf8')
+    fs.writeSync(fd, asText(content), undefined, 'utf8')
   } catch (error) {
     if (error instanceof GrammarError) throw error
     throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/basis.ts](../../packages/bizsim-pack/src/lib/gates/basis.ts#L201)（`checkBasis`）· [check.ts](../../packages/bizsim-pack/src/lib/check.ts#L161)（`runGate`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [gates/panel.ts](../../packages/bizsim-pack/src/lib/gates/panel.ts#L228)（`checkPanel`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: gates and calculators stay total for prototype-shaped lookups and panel seat claims
