---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-brief-contract
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-977-brief-core-hollow-refs-and-non-array-conditions: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-977: `brief-core.ts` accepts hollow `verified` crux `refs` and non-array `instrument.validation.conditions`

## 症状

`validateBrief()` 对以下两类明显无效的 `DECISION.json` 返回空错误 `errors: []`：
1. `crux` 条目 `status: "verified"` 但 `refs` 为 `[""]` 或 `[null, 123]`（甚至在 `decision_review` 下也通过）。
2. `instrument.validation.conditions` 为非数组字符串 `"none"`：在 `conditional_go` 下 `validateBrief` 放行，而 `adoptionGuardsOpen` / `checkBrief` 报错 `instrument.validation.conditions must be an array; found string`（validator 与 guard consumer 契约漂移）；在 `go` 下 `checkBrief` 也会放行。

## 根因

`packages/bizsim-pack/src/lib/brief-core.ts` 中：
1. `validateCrux` 仅判断 `array(item.refs).length === 0`，未验证数组元素是否为非空字符串。
2. `validateInstrument` 对 `validation.conditions` 直接调用 `array(validation.conditions)`，将非数组值静默吞没为 `[]`，与 `adoptionGuardsOpen` 的 fail-closed 类型检查不一致。

Boundary：合法的 `refs: ["B-001"]`、缺省或 `null` 的 `conditions`、`conditions: []` 必须继续通过。

## 复现

在有效 `decision_review` brief 副本上调用 `validateBrief(brief, { runType: 'decision_review', state })` 与 `runGate(dir, 'brief')`：

1. `brief.crux = [{ id: 'K1', claim: 'Margin holds', why: 'key', status: 'verified', refs: [''] }]`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告空引用错误）
2. `brief.crux = [{ id: 'K1', claim: 'Margin holds', why: 'key', status: 'verified', refs: [null, 123] }]`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告非法引用错误）
3. `brief.call.recommendation = 'conditional_go'`, `brief.instrument.validation.conditions = 'none'`
   → 观察：`validateBrief.errors` 为 `[]`，而 `runGate(dir, 'brief')` 报 `"cannot verify adoption guards: instrument.validation.conditions must be an array; found string"`
4. `brief.call.recommendation = 'go'`, `brief.instrument.validation.conditions = 'none'`
   → 观察：`validateBrief.errors` 为 `[]`（预期：报告 `conditions must be an array`）

## 本该红的检查

`tests/lib/gates/brief.e2e.ts` 未覆盖 `refs: [""]` / `[null]` 和非数组 `instrument.validation.conditions` 在 `validateBrief` 层面的断言。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round2-brief-roundtrip.spec.ts` :: `validateBrief rejects hollow crux refs and non-array validation conditions`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round2-brief-roundtrip.spec.ts -t "validateBrief rejects hollow crux refs and non-array validation conditions"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round2-brief-roundtrip.spec.ts -t "validateBrief rejects hollow crux refs and non-array validation conditions"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-977-brief-core-hollow-refs-and-non-array-conditions` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.ts a/packages/bizsim-pack/src/lib/brief-core.ts
index 3ea0dc16..209662a9 100644
--- b/packages/bizsim-pack/src/lib/brief-core.ts
+++ a/packages/bizsim-pack/src/lib/brief-core.ts
@@ -311,14 +311,7 @@ function validateCrux(crux: readonly unknown[], runType: string, fail: FailFn):
         }
       }
     }
-    const rawRefs = item.refs
-    const validRefs = Array.isArray(rawRefs)
-      ? rawRefs.filter(r => typeof r === 'string' && r.trim() !== '')
-      : []
-    if (Array.isArray(rawRefs) && rawRefs.some(r => typeof r !== 'string' || r.trim() === '')) {
-      fail(`${where}.refs`, 'every ref must be a non-empty string')
-    }
-    if (item.status === 'verified' && validRefs.length === 0 && !hasValidFormula) {
+    if (item.status === 'verified' && array(item.refs).length === 0 && !hasValidFormula) {
       fail(`${where}.refs`, 'a verified crux needs refs or a formula_ref')
     }
     if (item.status === 'not_verified' && !text(item.owner) && !text(item.route)) {
@@ -422,9 +415,6 @@ function validateInstrument(instrument: Record<string, unknown> | null, fail: Fa
   else {
     if (!text(validation.assessment)) fail('instrument.validation.assessment', 'is required')
     if (!text(validation.candidate)) fail('instrument.validation.candidate', 'is required')
-    if (validation.conditions !== undefined && validation.conditions !== null && !Array.isArray(validation.conditions)) {
-      fail('instrument.validation.conditions', `must be an array; found ${typeof validation.conditions}`)
-    }
     for (const [index, rawCond] of array(validation.conditions).entries()) {
       const where = `instrument.validation.conditions[${index}]`
       const condition = isRecord(rawCond) ? rawCond : {}
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`, `validateInstrument`, `adoptionGuardsOpen`)
- `tests/lib/gates/brief.e2e.ts`
