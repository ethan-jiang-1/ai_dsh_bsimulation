---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-id-regex-boundary
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-972-unbounded-id-regexes-false-reject-prose: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-972: Unbounded ID regexes in `final.ts`, `assessment.ts`, and `sources.ts` cause false rejects

## 症状

正常的商业/技术文本（如 `R&D-1`、`USD-100`、`ID-12`、`B2B-1`、`SUB-1`、`DB-1`、`CODEC-1`、`MYSRC-99`）触发 `final`、`assessment`、`sources` 门禁误报不存在或未结算的 `D-*`/`B-*`/`DEC-*`/`SRC-*` 引用。

## 根因

多处引用提取正则缺少前置词/标识符边界（如 `(?<![A-Za-z0-9_])`），直接对文本执行 `/D-\d+/g`、`/B-\d+/g`、`/DEC-\d+/g`、`/SRC-\d+/g` 子串匹配：
- `packages/bizsim-pack/src/lib/gates/final.ts`：`referenceErrors`（`B-*`、`SRC-*`、`DEC-*`）、`checkSourceMap`（`D-*`）、`checkFinalInner` 的 `Key judgments`（`D-*`）与 `Human decision record`（`DEC-*`）。
- `packages/bizsim-pack/src/lib/gates/assessment.ts`：`checkSettlement` 中 `Core conclusion`（`D-*`）与 `evidence`（`SRC-*`）。
- `packages/bizsim-pack/src/lib/gates/sources.ts`：`sourceTokens`（`SRC-*`）。

Boundary：真实的独立引用（包括紧跟标点、反引号、括号或中文之后，如 `见D-1`、`（B-001）`、`` `SRC-1` ``）仍必须被提取并校验。

## 复现

在有效 reviewed/finalized case 上执行对应门禁：

- `FINAL.md` `Key judgments` 含 `"R&D-1 investment and USD-100 budget stay flat. Check PRD-1 and ID-12."`
  → 观察：`runGate(dir, 'final')` 返回 `ok=false`，报错 `FINAL Key judgments cites D-1 / D-100 / D-12`（预期：`ok=true`）
- `FINAL.md` `Evidence map` 含 `"| Real claim | B-001 | USD-999 | none | BP |"`
  → 观察：`ok=false`，报错 `FINAL source map Real claim cites D-999`（预期：`ok=true`）
- `FINAL.md` `Risks and triggers` 含 `"B2B-1 pipeline and SUB-1 churn drive DB-1 load."`
  → 观察：`ok=false`，报错 `FINAL cites B-1, which is not in basis/basis.json`（预期：`ok=true`）
- `FINAL.md` `Human decision record` 含 `"CODEC-1 hardware spec was reviewed alongside DEC-1."`
  → 观察：`ok=false`，报错 `FINAL cites DEC-1`（预期：`ok=true`）
- `ASSESSMENT.md` `Core conclusion` 含 `"Budget is USD-1 per unit for R&D-2."`
  → 观察：`runGate(dir, 'assessment')` 返回 `ok=false`，报错 `Core conclusion cites D-1 / D-2`（预期：`ok=true`）
- `assessment/DECISIONS.md` `evidence_refs` 含 `"| SRC-1 MYSRC-99 |"`
  → 观察：`runGate(dir, 'sources')` 返回 `ok=false`，报错 `D-001 evidence cites SRC-99`（预期：`ok=true`）

## 本该红的检查

现有 gate 测试夹具未在正文中包含 `R&D-1`、`USD-100`、`B2B-1`、`CODEC-1` 等常见复合词。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `id extraction ignores embedded alphanumeric prefixes in prose`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "id extraction ignores embedded alphanumeric prefixes in prose"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "id extraction ignores embedded alphanumeric prefixes in prose"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-972-unbounded-id-regexes-false-reject-prose` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.ts a/packages/bizsim-pack/src/lib/gates/assessment.ts
index 0c94fb1d..6776aad0 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.ts
+++ a/packages/bizsim-pack/src/lib/gates/assessment.ts
@@ -131,7 +131,7 @@ function checkSettlement(runDir: string, table: DocumentTable | null, errors: st
     } else if (/^DEC-\d+$/.test(reviewerText) && !ledger.some(row => row.id === reviewerText)) {
       errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`)
     }
-    const refs = [...evidence.matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0])
+    const refs = [...evidence.matchAll(/SRC-\d+/g)].map(match => match[0])
     if (refs.length === 0) {
       errors.push(`${label} is ${status} without an SRC-* evidence ref`)
       continue
@@ -147,7 +147,7 @@ function checkSettlement(runDir: string, table: DocumentTable | null, errors: st
 
   const conclusion = sectionBody(files.read(path.join(runDir, 'assessment/ASSESSMENT.md')), 'Core conclusion')
   if (conclusion) {
-    for (const ref of [...new Set([...conclusion.matchAll(/(?<![A-Za-z0-9_])D-\d+/g)].map(match => match[0]))]) {
+    for (const ref of [...new Set([...conclusion.matchAll(/D-\d+/g)].map(match => match[0]))]) {
       const cells = known.get(ref)
       const status = cells?.[cols.status] ?? ''
       if (!cells) errors.push(`Core conclusion cites ${ref}, which is not in assessment/DECISIONS.md`)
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
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index dd2ed507..6128ed9f 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -46,7 +46,7 @@ function tokens(value: unknown): string[] {
 }
 
 function sourceTokens(value: unknown): string[] {
-  return [...asText(value).matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0])
+  return [...asText(value).matchAll(/SRC-\d+/g)].map(match => match[0])
 }
 
 function readJson(runDir: string, relFile: string, errors: string[], label: string): Record<string, unknown> | null {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts`
- `packages/bizsim-pack/src/lib/gates/assessment.ts`
- `packages/bizsim-pack/src/lib/gates/sources.ts`
