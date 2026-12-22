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
review_note: pnpm backlog:prove-red BUG-973-final-evidence-map-placeholder-ref-columns: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-973: `final.ts` `checkSourceMap()` allows all-placeholder reference columns in `Evidence map`

## 症状

`deliverables/FINAL.md` 的 `## Evidence map` 表中，只要 `claim` 列是非占位文本，即使 `basis`、`judgment`、`decision`、`evidence` 四列全部填入占位符（`—`、`N/A`、`placeholder`），`runGate(dir, 'final')` 仍返回 `ok: true`。

## 根因

`packages/bizsim-pack/src/lib/gates/final.ts` 的 `checkSourceMap` 仅对 `claim` 列调用了 `isPlaceholderText(claim)`；对其余列 `cells.slice(1)` 只判断 `!cell.trim()`（非空字符），未校验是否全部为占位符。

Boundary：只要引用列中至少有一列包含真实的非占位引用（例如 `basis` 为 `B-001`、其余为 `—` 或 `none`），该行必须继续通过。

## 复现

在有效 `FINAL.md` 的 `## Evidence map` 中将 `| summary | ... |` 行替换为以下任一行并执行 `runGate(dir, 'final')`：

- `| Real claim | — | — | — | — |` → 观察：`ok=true`（预期：`ok=false`）
- `| Real claim | N/A | N/A | N/A | N/A |` → 观察：`ok=true`（预期：`ok=false`）
- `| Real claim | placeholder | placeholder | placeholder | placeholder |` → 观察：`ok=true`（预期：`ok=false`）

## 本该红的检查

`BUG-919` 仅针对 `claim` 列补充了占位检查，`BUG-956` 仅覆盖了 `Key judgments` 多行占位，均未覆盖 `Evidence map` 其余四列全占位。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的占位符校验必须复用统一语义且覆盖所有必填列与多行正文块，避免以单列或单行非空蒙混过关。
- 同组: `BUG-973`, `BUG-974`, `BUG-979`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL Evidence map rejects rows where all reference columns are placeholders`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "FINAL Evidence map rejects rows where all reference columns are placeholders"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "FINAL Evidence map rejects rows where all reference columns are placeholders"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-973-final-evidence-map-placeholder-ref-columns` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 1cfbf2d5..2ab8ccaa 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -127,13 +127,13 @@ function referenceErrors(runDir: string, text: string): string[] {
   const errors: string[] = []
   const basis = basisIds(runDir)
   const sources = sourceIds(runDir)
-  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])B-\d+/g)].map(match => match[0]))) {
+  for (const ref of new Set([...text.matchAll(/B-\d+/g)].map(match => match[0]))) {
     if (!basis.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/basis.json`)
   }
-  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0]))) {
+  for (const ref of new Set([...text.matchAll(/SRC-\d+/g)].map(match => match[0]))) {
     if (!sources.has(ref)) errors.push(`FINAL cites ${ref}, which is not in basis/sources.json`)
   }
-  for (const ref of new Set([...text.matchAll(/(?<![A-Za-z0-9_])DEC-\d+/g)].map(match => match[0]))) {
+  for (const ref of new Set([...text.matchAll(/DEC-\d+/g)].map(match => match[0]))) {
     if (!decisionExists(runDir, ref)) errors.push(`FINAL cites ${ref}, which is not in decisions/DECISIONS.md`)
   }
   for (const file of extractEvidenceFiles(text)) {
@@ -175,10 +175,10 @@ function checkSourceMap(text: string, statuses: ReadonlyMap<string, string>, err
     const claim = cells[c0] ?? ''
     if (!claim) errors.push('FINAL Evidence map row has no claim')
     else if (isPlaceholderText(claim)) errors.push(`FINAL Evidence map row claim "${claim}" is a placeholder`)
-    if (cells.slice(1).every(cell => isPlaceholderText(cell))) {
+    if (cells.slice(1).every(cell => !cell.trim())) {
       errors.push(`FINAL Evidence map row "${claim || '?'}" names no basis, judgment, decision, or evidence`)
     }
-    const dids = [...new Set(cells.flatMap(cell => [...cell.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0])))]
+    const dids = [...new Set(cells.flatMap(cell => [...cell.matchAll(/D-\d+/g)].map(match => match[0])))]
     checkDids(dids, statuses, errors, `FINAL source map ${claim || '?'}`)
   }
 }
@@ -317,7 +317,7 @@ function checkFinalInner(runDir: string): GateCheckResult {
 
     const keyJudgments = sectionBody(text, 'Key judgments')
     if (keyJudgments !== null) {
-      const refs = [...new Set([...keyJudgments.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0]))]
+      const refs = [...new Set([...keyJudgments.matchAll(/D-\d+/g)].map(match => match[0]))]
       checkDids(refs, statuses, errors, 'FINAL Key judgments')
     }
     checkSourceMap(text, statuses, errors)
@@ -333,7 +333,7 @@ function checkFinalInner(runDir: string): GateCheckResult {
 
   const human = sectionBody(text, 'Human decision record')
   if (human !== null) {
-    const ids = [...new Set([...human.matchAll(/(?<![A-Za-z0-9_])DEC-\d+/g)].map(match => match[0]))]
+    const ids = [...new Set([...human.matchAll(/DEC-\d+/g)].map(match => match[0]))]
     if (ids.length === 0) errors.push('FINAL Human decision record has no DEC-* reference')
     for (const id of ids) {
       if (!decisionExists(runDir, id)) errors.push(`FINAL Human decision record cites ${id}, which is not in decisions/DECISIONS.md`)
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts` (`checkSourceMap`)
- `packages/bizsim-pack/src/lib/document.ts` (`isPlaceholderText`)
