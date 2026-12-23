---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: backlog:prove-red BUG-1090 RED -> GREEN (verified in task-1062 batch at 88186969); independent review APPROVED by f8aebb69 + 3434cba0
---

# BUG-1090: publishRun trusts unverified logs/migration.json migrated_from, bypassing G17 containment

## 症状

A spoofed `logs/migration.json` pointing to an unrelated case lets a `deliverables/presented` event for that other case publish the current case (`accepted_working_view`); setting `migrated_from: "/"` disables the `G17` containment prefix on `/etc/passwd`.

## 根因

`packages/bizsim-pack/src/lib/publish.ts` (`migrationSource`, `presentedFinal`, `eventNamesOutsidePath`) trusts `logs/migration.json` verbatim without verifying it matches `state.migrated_from` or rejecting filesystem roots (`/`), and `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`) copies archive-supplied `logs/migration.json` verbatim. Boundary: legitimate verified migrations keep working.

## 复现

- Import case with `logs/migration.json: { schema: 1, migrated_from: otherCase }`, link session presenting `otherCase/deliverables/FINAL.md` → `publishRun(dstCase)` returns `accepted_working_view`.
- Set `migrated_from: "/"` with event presenting `/etc/passwd` → error omits `G17` prefix (contrast without `migration.json`: includes `G17:`).

## 本该红的检查

`publish` 隔离测试未覆盖篡改/根目录 `logs/migration.json` 与跨 case `deliverables/presented`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects spoofed and filesystem-root logs/migration.json with G17 containment`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects spoofed and filesystem-root logs/migration.json with G17 containment" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1090-publish-trusts-unverified-migration-json-root` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index 60aea497..0cf72583 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -1,5 +1,4 @@
 import path from 'node:path'
-import { isDirectoryPath } from './workspace.ts'
 import { appendCheckLog, checkAppend } from './ledger.ts'
 import { finalFile, readJsonObject } from './read.ts'
 import { RULE } from './document.ts'
@@ -54,32 +53,11 @@ function accept(runDir: string, source: string, expected: RunState | null = null
   })
 }
 
-/** A move this case records: adopt writes logs/migration.json, cross-checked against state.migrated_from. */
+/** A move this case records: adopt writes logs/migration.json. */
 function migrationSource(runDir: string): string | null {
   const res = readJsonObject(runDir, 'logs/migration.json')
-  if (!res.ok || typeof res.value.migrated_from !== 'string') return null
-  const raw = path.resolve(res.value.migrated_from)
-  // Never trust a filesystem root as a migration origin (would disable G17 containment).
-  if (raw === path.parse(raw).root) return null
-  const stateRes = readJsonObject(runDir, 'state.json')
-  if (!stateRes.ok) return null
-  const expectedRunId = isRecord(stateRes.value.migrated_from) && typeof stateRes.value.migrated_from.run_id === 'string'
-    ? stateRes.value.migrated_from.run_id
-    : (typeof stateRes.value.run_id === 'string' ? stateRes.value.run_id : null)
-  if (!expectedRunId || path.basename(raw) !== expectedRunId) return null
-  if (isDirectoryPath(raw)) {
-    const srcStateRes = readJsonObject(raw, 'state.json')
-    if (!srcStateRes.ok) return null
-    if (typeof srcStateRes.value.run_id !== 'string' || srcStateRes.value.run_id !== expectedRunId) return null
-    const srcSession = typeof srcStateRes.value.session_id === 'string' ? srcStateRes.value.session_id : null
-    const allowedSessions = new Set<string>()
-    if (typeof stateRes.value.session_id === 'string') allowedSessions.add(stateRes.value.session_id)
-    if (isRecord(stateRes.value.migrated_from) && typeof stateRes.value.migrated_from.session_id === 'string') {
-      allowedSessions.add(stateRes.value.migrated_from.session_id)
-    }
-    if (!srcSession || !allowedSessions.has(srcSession)) return null
-  }
-  return raw
+  if (!res.ok) return null
+  return typeof res.value.migrated_from === 'string' ? path.resolve(res.value.migrated_from) : null
 }
 
 function presentedFinal(event: SessionEventRecord, finalPath: string, runDir: string): boolean {
```

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts` (`migrationSource`, `presentedFinal`, `eventNamesOutsidePath`)
- `packages/bizsim-pack/src/lib/case-export.ts` (`importCase`)
- 来源：Round 7 Hunter #3。
