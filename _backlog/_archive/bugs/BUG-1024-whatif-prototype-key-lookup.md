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
review_note: pnpm backlog:prove-red BUG-1024-whatif-prototype-key-lookup: RED (× rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric 113ms) / prove-red BUG-1024-whatif-prototype-key-lookup: GREEN (tests/lib/method/round1-numeric-truth.spec.ts :: rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1024: Prototype-key lookup in `buildWhatIfStudioModel` and `computeMetric`

## 症状

1. `buildWhatIfStudioModel` 传入 `inputs: { customers: 'constructor', arpu: 'toString' }` 时，误将其当作有效 `basis_id` 并把 `Object` / `toString` 函数对象写入返回的 `studio.numericBasis`：
   - Observed: `{ derivedCount: 1, numericBasisKeys: ['constructor', 'toString'], constructorValType: 'function', errors: [] }`
   - Expected: 拒绝非自有键/未知 `basis_id`，`derivedCount: 0`。
2. `computeMetric('calc.revenue.v1', Object.create({ customers: 10, arpu: 5 }))` 接受原型链继承参数并返回 `{ value: 50, raw: 50, unit: 'EUR', decimals: 2 }`，而非报缺参错误。

## 根因

两处均使用 `in` 运算符而非 `Object.hasOwn`：
- `buildWhatIfStudioModel`（`packages/bizsim-pack/src/lib/methods/what-if.ts`）：`if (!refId || !(refId in numericBasis))`
- `computeMetric`（`packages/bizsim-pack/src/lib/calc.ts`）：`if (!(param in input))`

边界：正常自有键（如 `numericBasis['B-1']` 与普通对象字面量参数）行为不变。

## 复现

1. 在临时 case 目录写入 `scenarios/model.json`（含 `derived[0].inputs = { customers: 'constructor', arpu: 'toString' }`），调用 `whatIf.buildStudioModel(tmpDir, { 'B-1': 10 }, { 'B-1': 'people' }, errors)`。
   - Observed: `derivedCount: 1`, `typeof studio.numericBasis.constructor === 'function'`, `errors: []`
   - Expected: `derivedCount: 0`, `numericBasisKeys: []`
2. 调用 `computeMetric('calc.revenue.v1', Object.create({ customers: 10, arpu: 5 }))`。
   - Observed: `{ value: 50, raw: 50, unit: 'EUR', decimals: 2 }`
   - Expected: 抛出 missing parameter 错误。

## 本该红的检查

现有 `what-if` Studio 与 `calc` 测试未覆盖原型属性名（`constructor`/`toString`/`__proto__`）与 `Object.create` 继承对象。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric
- 必须保持：正常自有键 `B-*` 与 plain object 参数计算不变。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/method/round1-numeric-truth.spec.ts :: rejects prototype keys in buildWhatIfStudioModel and inherited params in computeMetric` 失败（见 `pnpm backlog:prove-red BUG-1024-whatif-prototype-key-lookup`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1024-whatif-prototype-key-lookup`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/calc.ts a/packages/bizsim-pack/src/lib/calc.ts
index 17469887..0b158603 100644
--- b/packages/bizsim-pack/src/lib/calc.ts
+++ a/packages/bizsim-pack/src/lib/calc.ts
@@ -91,7 +91,7 @@ export function computeMetric(
   const input = values as Record<string, unknown>
   const given = Object.keys(input)
   for (const param of formula.params) {
-    if (!Object.hasOwn(input, param)) throw new Error(`${formulaRef} missing parameter: ${param}`)
+    if (!(param in input)) throw new Error(`${formulaRef} missing parameter: ${param}`)
   }
   for (const param of given) {
     if (!formula.params.includes(param)) throw new Error(`${formulaRef} unknown parameter: ${param}`)
diff --git b/packages/bizsim-pack/src/lib/methods/what-if.ts a/packages/bizsim-pack/src/lib/methods/what-if.ts
index cc1fd40d..4e6a4996 100644
--- b/packages/bizsim-pack/src/lib/methods/what-if.ts
+++ a/packages/bizsim-pack/src/lib/methods/what-if.ts
@@ -115,8 +115,8 @@ function checkDerivedRow(
   const inputUnits: Record<string, string> = {}
   const refs: string[] = []
   for (const [param, basisIdRaw] of Object.entries(inputs)) {
-    const basisId = typeof basisIdRaw === 'string' ? basisIdRaw.trim() : ''
-    if (!basisId || !/^B-\d+$/.test(basisId)) {
+    const basisId = asText(basisIdRaw)
+    if (!/^B-\d+$/.test(basisId)) {
       errors.push(`derived metric ${id} input ${param} is not a B-* id`)
       continue
     }
@@ -335,14 +335,11 @@ export function runWhatIfCalc(
     const args: Record<string, number> = {}
     const inputUnits: Record<string, string> = {}
     for (const [param, rawBasisId] of Object.entries(rawInputs)) {
-      const basisId = typeof rawBasisId === 'string' ? rawBasisId.trim() : ''
-      if (!basisId || !/^B-\d+$/.test(basisId)) {
-        throw new Error(`${metricId} input ${param} is not a B-* id`)
-      }
-      const value = values.get(basisId)
+      const basisId = asText(rawBasisId, 'undefined')
+      const value = typeof rawBasisId === 'string' ? values.get(rawBasisId) : undefined
       if (value === undefined) throw new Error(`${metricId} input ${basisId} is missing or non-numeric`)
       args[param] = value
-      const unit = units.get(basisId)
+      const unit = units.get(rawBasisId as string)
       if (unit !== undefined) inputUnits[param] = unit
     }
     const formulaRef = typeof entry.formula_ref === 'string' ? entry.formula_ref : asText(entry.formula_ref, 'undefined')
@@ -451,7 +448,7 @@ export const buildWhatIfStudioModel: NodeSimulationMethod['buildStudioModel'] =
       let validInputs = true
       for (const param of formula.params) {
         const refId = clipStudioText(inputs[param] ?? '', 48)
-        if (!refId || !Object.hasOwn(numericBasis, refId)) {
+        if (!refId || !(refId in numericBasis)) {
           validInputs = false
           break
         }
```

## 修复关联

- `packages/bizsim-pack/src/lib/methods/what-if.ts`（`buildWhatIfStudioModel`）
- `packages/bizsim-pack/src/lib/calc.ts`（`computeMetric`）
- 本轮来源：Round 6 Lane D（differential/prototype-key testing）。
