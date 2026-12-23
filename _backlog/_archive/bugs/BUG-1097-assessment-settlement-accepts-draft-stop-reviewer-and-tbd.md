---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: backlog:prove-red BUG-1097 RED -> GREEN (verified in task-1062 batch at 88186969); independent review APPROVED by f8aebb69 + 3434cba0
---

# BUG-1097: checkSettlement accepts draft/stop DEC-* reviewer and TBD placeholder cells in assessment/DECISIONS.md

## 症状

A v5+ `assessment/DECISIONS.md` row filled with `"TBD"` across required columns and citing a `draft` `stop` decision (`DEC-001`) passes `checkAssessment` cleanly (`{ ok: true, errors: [] }`).

## 根因

`packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`) checks only `ledger.some(row => row.id === reviewerText)` (ignoring `status`/`option`) and `!value.trim()` (ignoring `isPlaceholderText`). Boundary: confirmed non-stop reviewer rows with real content pass.

## 复现

`decisions/DECISIONS.md` = `DEC-001 | review_route | reviewed | stop | none | user | draft | NOT confirmed`; `assessment/DECISIONS.md` = `D-1 | TBD | TBD | SRC-1 | TBD | TBD | accepted | DEC-001 | TBD`:
- `checkAssessment` → `{"ok":true,"errors":[]}`

## 本该红的检查

`checkAssessment` 测试缺少 `draft`/`stop` reviewer 与全 `TBD` 占位符反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects draft/stop reviewer DEC-id and TBD placeholder cells in checkAssessment`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects draft/stop reviewer DEC-id and TBD placeholder cells in checkAssessment" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1097-assessment-settlement-accepts-draft-stop-reviewer-and-tbd` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/assessment.ts a/packages/bizsim-pack/src/lib/gates/assessment.ts
index e119a05f..0c94fb1d 100644
--- b/packages/bizsim-pack/src/lib/gates/assessment.ts
+++ a/packages/bizsim-pack/src/lib/gates/assessment.ts
@@ -6,7 +6,7 @@ import { hasSection, hasSectionContent, headerValue, sectionBody } from '../md.t
 import { isPlaceholderBlock } from '../document.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
-import { assertStructuralClean, isPlaceholderText, parseDocument, type DocumentTable } from '../document.ts'
+import { assertStructuralClean, parseDocument, type DocumentTable } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 
@@ -58,19 +58,6 @@ function sourceLedger(runDir: string, errors: string[]): Map<string, Record<stri
   return map
 }
 
-function validateSettlementCells(
-  label: string,
-  namedValues: readonly [string, string][],
-  errors: string[],
-): void {
-  for (const [name, value] of namedValues) {
-    if (!value.trim()) errors.push(`${label} has no ${name}`)
-    else if (name !== 'status' && name !== 'reviewer' && isPlaceholderText(value)) {
-      errors.push(`${label} ${name} is a placeholder`)
-    }
-  }
-}
-
 function checkSettlement(runDir: string, table: DocumentTable | null, errors: string[]): void {
   const files = caseFiles(runDir)
   const headers = (table?.headers ?? []).map(h => h.trim().toLowerCase())
@@ -130,7 +117,9 @@ function checkSettlement(runDir: string, table: DocumentTable | null, errors: st
       ['confidence', confidence], ['impact', impact], ['status', status],
       ['reviewer', reviewer], ['plan_effect', planEffect],
     ]
-    validateSettlementCells(label, namedValues, errors)
+    for (const [name, value] of namedValues) {
+      if (!value.trim()) errors.push(`${label} has no ${name}`)
+    }
     if (!(STATUSES as readonly string[]).includes(status)) {
       errors.push(`${label} has unknown status "${status}"`)
       continue
@@ -139,15 +128,8 @@ function checkSettlement(runDir: string, table: DocumentTable | null, errors: st
     const reviewerText = reviewer.trim()
     if (!/^human:\s*\S+/.test(reviewerText) && !/^DEC-\d+$/.test(reviewerText)) {
       errors.push(`${label} is ${status} but its reviewer is not DEC-* or human:<name>`)
-    } else if (/^DEC-\d+$/.test(reviewerText)) {
-      const reviewerRow = ledger.find(row => row.id === reviewerText)
-      if (!reviewerRow) {
-        errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`)
-      } else if (reviewerRow.status !== 'confirmed') {
-        errors.push(`${label} reviewer ${reviewerText} is not confirmed (status: ${reviewerRow.status})`)
-      } else if (reviewerRow.option === 'stop') {
-        errors.push(`${label} reviewer ${reviewerText} cannot be a stop decision`)
-      }
+    } else if (/^DEC-\d+$/.test(reviewerText) && !ledger.some(row => row.id === reviewerText)) {
+      errors.push(`${label} reviewer ${reviewerText} is not in decisions/DECISIONS.md`)
     }
     const refs = [...evidence.matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0])
     if (refs.length === 0) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`)
- 来源：Round 7 Hunter #3。
