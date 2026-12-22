---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-gate-placeholder
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-974-plan-unknown-placeholder-and-multiline-objective: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-974: `plan.ts` accepts placeholder `owner`/`route` under `unknown` and multiline placeholders in `Objective And Boundary`

## 症状

在 `decision_review` 的 `candidates/C1/PLAN.md` 中：
1. `unknown — owner: unknown; route: unknown`、`unknown — owner: 未知; route: 未知`、`unknown — owner: none; route: none`、`unknown — owner: 无; route: 暂无` 均通过 `runGate(dir, 'plan')`（Round 4 `BUG-951` 修复不彻底）。
2. `plan_level: candidate` 下，`## Objective And Boundary` 仅含多行占位符（`- 待补充\n- 待定`）时仍通过 `runGate(dir, 'plan')`（与 `BUG-956` 同类遗漏）。

## 根因

1. `packages/bizsim-pack/src/lib/gates/plan.ts` 中 `badCell` 对 `unknown` 行的 `owner:`/`route:` 值调用 `isPlaceholderText`，但 `isPlaceholderText` 不包含 `unknown`/`未知`/`none`/`无`/`暂无`。
2. `checkCandidatePlan` 对 `## Objective And Boundary` 正文调用的是单行谓词 `badCell(objective)`，而非块级谓词 `isPlaceholderBlock(objective)`。

Boundary：带真实责任人与验证路径的 `unknown — owner: founder; route: PEV-C` 与真实多行目标说明必须继续通过。

## 复现

在 `decision_review` case 的 `candidates/C1/PLAN.md` 中替换单元格或段落后执行 `runGate(dir, 'plan')`：

1. 将 `KPI And Guardrails` 单元格替换为以下任一值：
   - `"unknown — owner: unknown; route: unknown"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: 未知; route: 未知"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: none; route: none"` → 观察：`ok=true`（预期：`ok=false`）
   - `"unknown — owner: 无; route: 暂无"` → 观察：`ok=true`（预期：`ok=false`）
2. 将 `plan_level` 改为 `candidate`，补齐必需表并写入：
   ```markdown
   ## Objective And Boundary

   - 待补充
   - 待定
   ```
   → 观察：`ok=true, errors=[]`（预期：`ok=false`）

## 本该红的检查

`tests/lib/gates/round4-field-semantics.spec.ts` 中 `BUG-951` 用例仅测了空值与 `TBD`，未测 `unknown`/`未知`/`none`/`无`/`暂无`；也未测 `plan_level: candidate` 的 `## Objective And Boundary` 多行占位。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-974-plan-unknown-placeholder-and-multiline-objective` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/plan.ts a/packages/bizsim-pack/src/lib/gates/plan.ts
index 5f2bd22a..52aed587 100644
--- b/packages/bizsim-pack/src/lib/gates/plan.ts
+++ a/packages/bizsim-pack/src/lib/gates/plan.ts
@@ -1,6 +1,6 @@
 import path from 'node:path'
 import { caseFiles } from '../read.ts'
-import { isPlaceholderBlock, isPlaceholderText } from '../document.ts'
+import { isPlaceholderText } from '../document.ts'
 import { headerValue, sectionBody, sectionTable } from '../md.ts'
 import { comparisonSet } from '../decisions.ts'
 import { readState, type RunState } from '../state.ts'
@@ -52,8 +52,6 @@ function labelledValue(text: string, label: RegExp): string | null {
   return match ? text.slice(match.index + match[0].length).split(/[;；,，]/)[0]?.trim() ?? '' : null
 }
 
-const UNKNOWN_PLACEHOLDER_RE = /^(?:unknown|未知|none|无|暂无)$/i
-
 function badCell(value: unknown): boolean {
   const text = asText(value).trim()
   if (isPlaceholderText(text)) return true
@@ -61,9 +59,7 @@ function badCell(value: unknown): boolean {
   if (UNKNOWN_LEAD.test(text)) {
     const owner = labelledValue(text, HAS_OWNER)
     const route = labelledValue(text, HAS_ROUTE)
-    return owner === null || route === null
-      || isPlaceholderText(owner) || UNKNOWN_PLACEHOLDER_RE.test(owner)
-      || isPlaceholderText(route) || UNKNOWN_PLACEHOLDER_RE.test(route)
+    return owner === null || route === null || isPlaceholderText(owner) || isPlaceholderText(route)
   }
   return false
 }
@@ -148,7 +144,7 @@ function checkCandidatePlan(runDir: string, candidate: string, targetPhase: stri
   if (validLevel && level === 'candidate') {
     const objective = sectionBody(text, 'Objective And Boundary')
     if (objective === null) errors.push('candidate plan missing ## Objective And Boundary')
-    else if (isPlaceholderBlock(objective) || badCell(objective)) errors.push('## Objective And Boundary is empty or a placeholder')
+    else if (badCell(objective)) errors.push('## Objective And Boundary is empty or a placeholder')
   }
   return errors
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/plan.ts` (`badCell`, `labelledValue`, `checkCandidatePlan`)
- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`, `isPlaceholderBlock`)
