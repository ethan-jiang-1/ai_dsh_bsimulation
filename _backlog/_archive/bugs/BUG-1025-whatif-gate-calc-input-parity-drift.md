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
review_note: pnpm backlog:prove-red BUG-1025-whatif-gate-calc-input-parity-drift: RED (× checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs 191ms) / prove-red BUG-1025-whatif-gate-calc-input-parity-drift: GREEN (tests/lib/method/round1-numeric-truth.spec.ts :: checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs); approved by subagent:017a2bc9-7316-48fa-b7fa-274f31545a1d
---

# BUG-1025: Parity drift between `checkWhatIfScenario` (v12) and `runWhatIfCalc` on non-string and non-`B-*` inputs

## 症状

同一份 `scenarios/model.json`（`run_schema_version: 12`）在 `scenario` gate 与 `runWhatIfCalc` 上得出相反结论：
1. `inputs: { customers: ['B-1'], arpu: 'B-2' }`（数组而非字符串）：
   - `checkScenario` → `{ ok: true, errors: [] }`
   - `runCalc` → 抛出 `rev input B-1 is missing or non-numeric`
2. `inputs: { customers: 'cust_raw', arpu: 'B-2' }`（`basis.json` 含非 `B-*` 键 `cust_raw`）：
   - `checkScenario` → `{ ok: false, errors: ['derived metric rev input customers is not a B-* id', 'derived metric rev: calc.revenue.v1 missing parameter: customers'] }`
   - `runCalc` → 成功返回 `{ method: 'what-if', outputs: [{ metric_id: 'rev', formula_ref: 'calc.revenue.v1', value: 500, unit: 'EUR' }], modelPath: 'scenarios/model.json' }`

## 根因

`checkDerivedRow` 与 `runWhatIfCalc`（`packages/bizsim-pack/src/lib/methods/what-if.ts`）各自用不同谓词解析 `entry.inputs` 值：`checkDerivedRow` 使用 `asText(basisIdRaw)`（将单元素数组 `['B-1']` 强转为 `'B-1'`）并校验 `/^B-\d+$/`，而 `runWhatIfCalc` 要求 `typeof rawBasisId === 'string'` 却未校验 `/^B-\d+$/`。

边界：合法的字符串 `B-*` 引用必须同时被两者接受并算出完全相同的数值与单位。

## 复现

创建临时 case 目录，写入 `basis/basis.json`（含 `B-1=10`, `cust_raw=10`, `B-2=50`）、`scenarios/SCENARIOS.md`（合法 v12 表），以 `{ run_schema_version: 12 }` 分别调用 `whatIf.checkScenario` 与 `whatIf.runCalc(dir, { write: false })`：
- Case 1 `customers: ['B-1']`:
  - Observed: `checkScenario={ ok: true, errors: [] }`, `runCalc` throws `rev input B-1 is missing or non-numeric`
  - Expected: 两者一致拒绝非字符串引用。
- Case 2 `customers: 'cust_raw'`:
  - Observed: `checkScenario={ ok: false, ... }`, `runCalc` succeeds with `value: 500`
  - Expected: 两者一致拒绝非 `B-*` 引用。

## 本该红的检查

缺少对 `checkWhatIfScenario` 与 `runWhatIfCalc` 共享输入校验的差分测试（仅测试了合法字符串 `B-*`）。

## 修复编组

- 编组: cluster
- 共同契约: 确定性财务计算与单位校验（`shared/what-if.ts`、`lib/calc.ts`、`shared/methods/multi-period-cashflow.ts`、`lib/methods/what-if.ts`）必须对币种、量级、周期、舍入、原型键和 gate/calc 输入语义保持 fail-closed 与完全一致。
- 同组: BUG-1021, BUG-1022, BUG-1023, BUG-1024, BUG-1025
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-session-trace-fidelity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/method/round1-numeric-truth.spec.ts :: checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs
- 必须保持：合法字符串 `B-*` 引用在两个入口保持一致结果。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/method/round1-numeric-truth.spec.ts :: checkWhatIfScenario and runWhatIfCalc agree on non-string and non-B-* inputs` 失败（见 `pnpm backlog:prove-red BUG-1025-whatif-gate-calc-input-parity-drift`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1025-whatif-gate-calc-input-parity-drift`（反向补丁见下）。

```diff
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

- `packages/bizsim-pack/src/lib/methods/what-if.ts`（`checkDerivedRow`, `runWhatIfCalc`）
- 本轮来源：Round 6 Lane D（differential testing）。
