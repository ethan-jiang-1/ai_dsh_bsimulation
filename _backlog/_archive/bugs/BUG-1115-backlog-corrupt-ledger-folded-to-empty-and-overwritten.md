---
status: 已修
opened: 2026-12-23
severity: P0
source: toolchain
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1115-backlog-corrupt-ledger-folded-to-empty-and-overwritten RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1115: Corrupt _backlog/_archive/ledger.json is folded to empty, resets nextBugId to 1, and gets overwritten by gc --apply

## 症状

When `_backlog/_archive/ledger.json` or `escape-stats.json` is corrupt JSON, `readBacklogLedger()`/`readBacklogEscapeStats()` return `null` (indistinguishable from absent). `nextBugId()` resets to `1` (reusing pruned BUG IDs) and `runBacklogGc(root, { apply: true })` overwrites the entire cold ledger, wiping prior `epochs`, `watermark.nextBugIdFloor`, and `coveredRedirects`.

## 根因

`tools/backlog/archive-ledger.ts` lacks a strict reader (unlike `tools/openspec/archive-ledger.ts` `readOpenspecLedgerStrict`), and `tools/backlog/gc.ts` / `tools/backlog/new.ts` fall back to empty defaults. Boundary: genuinely absent ledger file on a fresh repo still initializes cleanly.

## 复现

Write `{corrupt json` into `_backlog/_archive/ledger.json` and `escape-stats.json`:
- `readBacklogLedger(corrupt)` → `null`; `nextBugId` → `1`
- `runBacklogGc(d, { apply: true, pool: "bugs", keepBugs: 0, now: "2026-12-23" })` overwrites `ledger.json` with `{"schema":1,"watermark":{"nextBugIdFloor":1},...}`.

## 本该红的检查

缺少 `tools/backlog` 损坏冷台账故障注入测试（对比 `tools/openspec/archive-ledger.ts`）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/backlog/backlog-gc.test.ts` :: `fails closed when archive ledger.json or escape-stats.json is corrupt`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "fails closed when archive ledger.json or escape-stats.json is corrupt" tests/checks/backlog/backlog-gc.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1115-backlog-corrupt-ledger-folded-to-empty-and-overwritten`（反向补丁见下）

```diff
diff --git b/tools/backlog/archive-ledger.ts a/tools/backlog/archive-ledger.ts
index a4e3c0d3..31b6176d 100644
--- b/tools/backlog/archive-ledger.ts
+++ a/tools/backlog/archive-ledger.ts
@@ -463,46 +463,6 @@ function normalizeEscapeStats(raw: Record<string, unknown>): BacklogEscapeStats
   }
 }
 
-/** Read and parse `_backlog/_archive/ledger.json`, returning `null` if absent and throwing if corrupt. */
-export function readBacklogLedgerStrict(root: string): BacklogArchiveLedger | null {
-  const file = path.join(root, BACKLOG_LEDGER_REL)
-  if (!fs.existsSync(file)) return null
-  let parsed: unknown
-  try {
-    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
-  } catch (error) {
-    throw new Error(`${BACKLOG_LEDGER_REL}: corrupt JSON (${error instanceof Error ? error.message : String(error)})`)
-  }
-  if (!isPlainObject(parsed)) {
-    throw new Error(`${BACKLOG_LEDGER_REL}: expected a JSON object`)
-  }
-  const shapeErrors = validateLedgerShape(parsed)
-  if (shapeErrors.length > 0) {
-    throw new Error(`${BACKLOG_LEDGER_REL}: invalid schema (${shapeErrors.join('; ')})`)
-  }
-  return normalizeLedger(parsed)
-}
-
-/** Read and parse `_backlog/_archive/escape-stats.json`, returning `null` if absent and throwing if corrupt. */
-export function readBacklogEscapeStatsStrict(root: string): BacklogEscapeStats | null {
-  const file = path.join(root, BACKLOG_ESCAPE_STATS_REL)
-  if (!fs.existsSync(file)) return null
-  let parsed: unknown
-  try {
-    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
-  } catch (error) {
-    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: corrupt JSON (${error instanceof Error ? error.message : String(error)})`)
-  }
-  if (!isPlainObject(parsed)) {
-    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: expected a JSON object`)
-  }
-  const shapeErrors = validateEscapeStatsShape(parsed)
-  if (shapeErrors.length > 0) {
-    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: invalid schema (${shapeErrors.join('; ')})`)
-  }
-  return normalizeEscapeStats(parsed)
-}
-
 /** Read and parse `_backlog/_archive/ledger.json`, returning `null` if missing or invalid. */
 export function readBacklogLedger(root: string): BacklogArchiveLedger | null {
   const file = path.join(root, BACKLOG_LEDGER_REL)
diff --git b/tools/backlog/gc.ts a/tools/backlog/gc.ts
index 5639c179..ccc9896b 100644
--- b/tools/backlog/gc.ts
+++ a/tools/backlog/gc.ts
@@ -33,8 +33,8 @@ import {
   isoDayDiff,
   maxBugIntervalId,
   normalizeBugIntervals,
-  readBacklogEscapeStatsStrict,
-  readBacklogLedgerStrict,
+  readBacklogEscapeStats,
+  readBacklogLedger,
   writeBacklogEscapeStats,
   writeBacklogLedger,
   type BacklogArchiveLedger,
@@ -720,8 +720,6 @@ export function runBacklogGc(root: string = repoRoot(), opts: BacklogGcOptions =
   const now = opts.now ?? localDate()
 
   if (!isValidIsoDate(now)) throw new Error(`invalid --now date: ${now}`)
-  const existingLedger = readBacklogLedgerStrict(root) ?? createEmptyBacklogLedger()
-  const existingEscapeStats = readBacklogEscapeStatsStrict(root) ?? createEmptyEscapeStats()
   const before = backlogArchiveCapacityStats(root)
   const notices: string[] = []
   const candidates: GcCandidate[] = []
@@ -774,6 +772,8 @@ export function runBacklogGc(root: string = repoRoot(), opts: BacklogGcOptions =
   }
 
   const parentSha = verifyCandidateGitCleanliness(root, prunable)
+  const existingLedger = readBacklogLedger(root) ?? createEmptyBacklogLedger()
+  const existingEscapeStats = readBacklogEscapeStats(root) ?? createEmptyEscapeStats()
   const {
     updatedLedger,
     updatedEscapeStats,
diff --git b/tools/backlog/new.ts a/tools/backlog/new.ts
index d9dbff7e..f9c099af 100644
--- b/tools/backlog/new.ts
+++ a/tools/backlog/new.ts
@@ -18,7 +18,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { fileURLToPath } from 'node:url'
 import { localDate, repoRoot } from '../../checks/gates/lib.ts'
-import { readBacklogLedgerStrict } from './archive-ledger.ts'
+import { readBacklogLedger } from './archive-ledger.ts'
 import { BUG_SOURCES } from './card.ts'
 import { errorMessageOf } from '../lib/errors.ts'
 
@@ -84,7 +84,7 @@ function pad3(value: string | number): string {
 
 /** Return next monotonic bug id: max(scan active + hot archive, README counter, ledger floor) + 1. */
 export function nextBugId(root: string): number {
-  let max = readBacklogLedgerStrict(root)?.watermark.nextBugIdFloor ?? 0
+  let max = readBacklogLedger(root)?.watermark.nextBugIdFloor ?? 0
   for (const dir of [path.join(root, '_backlog/bugs'), path.join(root, '_backlog/_archive/bugs')]) {
     if (!fs.existsSync(dir)) continue
     for (const name of fs.readdirSync(dir)) {
```

## 修复关联

- `tests/checks/backlog/backlog-gc.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `tools/backlog/archive-ledger.ts` (`readBacklogLedger`, `readBacklogEscapeStats`)
- `tools/backlog/gc.ts` (`runBacklogGc`)
- `tools/backlog/new.ts` (`nextBugId`)
- 来源：Round 7 Hunter #5。
