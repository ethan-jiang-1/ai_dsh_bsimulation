---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: round7-cockpit-lossy-projection
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1110-cases-silently-drops-non-decision-artifact-errors -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1110: readCase drops corrupt basis/basis.json and panel/verdicts/*.json errors, reporting error: null

## 症状

Residual outside Round 6 `BUG-1048` (`DECISIONS.md` and `DECISION.json`): on a run with corrupt `basis/basis.json` and `panel/verdicts/bad.json`, `/bizsim/cases` reports `error: null` while `buildProjection` reports both in `readErrors`.

## 根因

`packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`) filters `ledgerErrors` to `/^decisions\/DECISIONS\.md:/`, filters `status.readErrors` to `/^assessment\/DECISION\.json:/`, and never inspects `panel/verdicts/*.json`. Boundary: healthy runs remain `error: null`.

## 复现

Valid `basis`-phase run with corrupt `basis/basis.json` (`"{bad json"`) and `panel/verdicts/bad.json` (`"{bad"`):
- `readCases([ws])[0].runs[0].error` → `null`
- `buildProjection(runDir).readErrors` → lists both corrupt files.

## 本该红的检查

缺少 `readCases` 与 `buildProjection` 在非 decision 工件损坏时的报错一致性测试。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit backend projections (`studio.ts`, `cases.ts`, `projection.ts`) must surface malformed or unreadable artifact errors instead of silently folding them into empty/missing healthy states.
- 同组: BUG-1108, BUG-1110, BUG-1111

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `surfaces corrupt basis.json and panel/verdicts/*.json errors on readCases`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "surfaces corrupt basis.json and panel/verdicts/*.json errors on readCases" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1110-cases-silently-drops-non-decision-artifact-errors` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/cockpit/cases.ts a/packages/bizsim-pack/src/cockpit/cases.ts
index 53fe40f4..c2ae4c33 100644
--- b/packages/bizsim-pack/src/cockpit/cases.ts
+++ a/packages/bizsim-pack/src/cockpit/cases.ts
@@ -2,7 +2,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { briefStatus } from '../lib/brief.ts'
 import { comparisonSet } from '../lib/decisions.ts'
-import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
+import { isArtifactReadError } from '../lib/read.ts'
 import { readQuestionSafe } from '../lib/navigation.ts'
 import { readState, type RunState } from '../lib/state.ts'
 import { errorCodeOf, errorMessageOf } from '../lib/value.ts'
@@ -58,7 +58,7 @@ function briefMetaOf(runDir: string): {
     const status = briefStatus(runDir)
     const readyState = status.readiness.state
     const canRecommend = readyState === 'ready' || readyState === 'ready_with_gaps'
-    const unreadableBrief = status.readErrors?.[0]
+    const unreadableBrief = status.readErrors?.find(line => /^assessment\/DECISION\.json:/.test(line))
       ?? (status.readiness.completeness === 'unreadable:brief'
         ? 'assessment/DECISION.json: unreadable or invalid JSON'
         : null)
@@ -82,40 +82,6 @@ function briefMetaOf(runDir: string): {
   }
 }
 
-function checkCaseArtifactReadErrors(runDir: string): string | null {
-  const basisRes = readJsonObject(runDir, 'basis/basis.json')
-  if (basisRes.status !== 'absent' && !basisRes.ok) {
-    return `basis/basis.json: ${basisRes.error.message}`
-  }
-  const files = caseFiles(runDir)
-  const verdictsDir = path.join(runDir, 'panel/verdicts')
-  let verdictsKind: string
-  try {
-    verdictsKind = files.kind(verdictsDir)
-  } catch (error) {
-    if (isArtifactReadError(error)) return `panel/verdicts: ${errorMessageOf(error)}`
-    throw error
-  }
-  if (verdictsKind === 'unreadable') return 'panel/verdicts: unreadable'
-  if (verdictsKind === 'dir') {
-    let entries: string[]
-    try {
-      entries = files.list(verdictsDir)
-    } catch (error) {
-      if (isArtifactReadError(error)) return `panel/verdicts: ${errorMessageOf(error)}`
-      throw error
-    }
-    for (const name of entries) {
-      if (!name.endsWith('.json')) continue
-      const res = readJsonObject(runDir, `panel/verdicts/${name}`)
-      if (res.status !== 'absent' && !res.ok) {
-        return `panel/verdicts/${name}: ${res.error.message}`
-      }
-    }
-  }
-  return null
-}
-
 /**
  * Read one workspace run directory as a case row. `readWorkspace` pre-filters
  * entries with `isRunDir` and handles workspace-level `isRunDir`; an unreadable
@@ -149,8 +115,7 @@ function readCase(pathValue: string): CaseRunRow {
     // The pending prompt swallows an unreadable ledger to stay renderable; the
     // row still has to name what it could not read.
     const unreadableLedger = ledgerErrors.find(line => /^decisions\/DECISIONS\.md:/.test(line))
-    const artifactError = checkCaseArtifactReadErrors(runDir)
-    error = error ?? unreadableLedger ?? artifactError ?? null
+    error = error ?? unreadableLedger ?? null
   }
   const briefMeta = briefMetaOf(runDir)
   error = error ?? briefMeta.error ?? null
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts` (`briefMetaOf`, `readCase`)
- 来源：Round 7 Hunter #4。
