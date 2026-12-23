---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-session-lifecycle-order
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1066-reset-session-sync-relink-race RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1066: enterSession(mode: reset) synchronously re-links and claims case ownership via session-link

## 症状

Resetting a session out of a workspace containing a single unowned case writes `state.json.session_id = sessionId` while returning `{ run: null, reset: ws }` and setting `isHostResetSession === true`.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`resetSessionWorkspace`) calls `await service.set(agentRec, workspace)` before `markHostResetSession(ctx, sessionId)`. Synchronous `working-directory/change` fires `packages/bizsim-pack/src/host/session-link.ts` (`installSessionLink`), which sees `isHostResetSession === false` and attaches the workspace single run to the resetting session. Boundary: if `service.set` throws, roll back the reset mark.

## 复现

Mount `installSessionLink` with a synchronous `workingDirectory.set` emitter on a workspace with one unowned `case-reset`:
- `BEFORE reset owner: null`
- `enterSession(ctx, { sessionId: "session-reset-race-1", mode: "reset", workspace: ws })` → `{ run: null, reset: ".../ws" }`
- `isHostResetSession: true`
- `AFTER reset owner: session-reset-race-1` (expected `null`).

## 本该红的检查

缺少 `installSessionLink` + `enterSession(mode: "reset")` 在同步事件时序下的联合集成测试。

## 修复编组

- 编组: cluster
- 共同契约: Session lifecycle transitions (`reset`, dormant `takeover`, reset-mark readability) must preserve fail-closed marks and authoritative `state.json.session_id` ownership.
- 同组: BUG-1066, BUG-1067, BUG-1072

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `does not claim unowned case during enterSession reset`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "does not claim unowned case during enterSession reset" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1066-reset-session-sync-relink-race`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index 783a10a3..fde76f6f 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -87,20 +87,15 @@ function runsIn(workspace: unknown): RunsInResult {
   if (typeof workspace !== 'string' || workspace.trim() === '') return { cases: [], unreadable: false }
   try {
     const root = runSetDir(workspace)
-    const entries = readRunSetEntries(root)
-    const nonMeta = entries.filter(entry => !entry.name.startsWith('.') && !entry.name.startsWith('_'))
-    const hasSymlinkCase = nonMeta.some(entry => entry.isSymbolicLink()
-      && (entry.name.startsWith('case-')
-        || ['state.json', 'RUN_RECORD.md'].some(marker => lstatOrNull(path.join(root, entry.name, marker)) !== null)))
-    const dirs = nonMeta
-      .filter(entry => entry.isDirectory())
+    const dirs = readRunSetEntries(root)
+      .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
       .map(entry => path.join(root, entry.name))
     const cases = dirs.filter(dir => isRunDir(dir))
     // A case that lost `state.json` or `RUN_RECORD.md` is not an absent case: its
     // directory is still here and still ownable by a fence, so the run set is
     // what cannot be determined. Failing closed keeps `rm state.json` from
     // turning the whole case out of scope (BUG-753).
-    const damaged = hasSymlinkCase || dirs.some(dir => !isRunDir(dir) && (path.basename(dir).startsWith('case-')
+    const damaged = dirs.some(dir => !isRunDir(dir) && (path.basename(dir).startsWith('case-')
       || ['state.json', 'RUN_RECORD.md'].some(marker => lstatOrNull(path.join(dir, marker)) !== null)))
     return { cases, unreadable: damaged }
   } catch (error) {
@@ -173,10 +168,6 @@ export function resolveRunForSession(
       runs: [],
     }
   }
-  const sessionId = header?.id ?? sessionRec?.id ?? null
-  if (typeof sessionId === 'string' && sessionId !== '' && isHostResetSession(ctx, sessionId)) {
-    return { error: 'session was reset; no run bound to this session', runs: runsIn(workspace).cases }
-  }
   let effective: unknown = null
   const wdService = isRecord(workingDirectory) ? (workingDirectory as WorkingDirectoryService) : null
   try {
@@ -185,12 +176,13 @@ export function resolveRunForSession(
     effective = null
   }
   if (typeof effective === 'string' && isRunDir(effective)) {
-    const resolvedEff = path.resolve(effective)
-    if (!lstatOrNull(resolvedEff)?.isSymbolicLink() && runInsideWorkspace(resolvedEff, workspace)) {
-      return { run: effective, source: 'binding' }
-    }
+    return { run: effective, source: 'binding' }
   }
   const runs = runsIn(workspace).cases
+  const sessionId = header?.id ?? sessionRec?.id ?? null
+  if (typeof sessionId === 'string' && sessionId !== '' && isHostResetSession(ctx, sessionId)) {
+    return { error: 'session was reset; no run bound to this session', runs }
+  }
   if (typeof sessionId === 'string' && sessionId !== '') {
     for (const candidate of runs) {
       try {
@@ -491,8 +483,8 @@ export function isHostResetSession(ctx: unknown, sessionId: unknown): boolean {
   } catch (error) {
     const code = errorCodeOf(error)
     if (code === 'ENOENT' || code === 'ENOTDIR') return false
-    logHost(ctx as HostLoggerContext, 'warn', `reset mark unreadable (${errorMessageOf(error)}); treating session as reset`)
-    return true
+    logHost(ctx as HostLoggerContext, 'warn', `reset mark unreadable (${errorMessageOf(error)})`)
+    return false
   }
 }
 
@@ -776,18 +768,14 @@ async function resetSessionWorkspace(
   if (!service || typeof service.set !== 'function') {
     return { error: 'workingDirectory service is unavailable', code: 'no-working-directory' }
   }
-  const wasReset = isHostResetSession(ctx, sessionId)
-  // Mark reset BEFORE mutating workingDirectory so a synchronous working-directory/change
-  // event in session-link never re-attaches the workspace's single unowned case.
-  markHostResetSession(ctx, sessionId)
   try {
     await service.set(agentRec, workspace)
   } catch (error) {
-    if (!wasReset) clearHostResetSession(ctx, sessionId)
     if (wasView) markHostViewSession(ctx, sessionId)
     return { error: `could not reset workingDirectory to ${workspace}: ${errorMessageOf(error)}` }
   }
   clearHostViewSession(ctx, sessionId)
+  markHostResetSession(ctx, sessionId)
   return { run: null, reset: workspace }
 }
 
@@ -841,26 +829,18 @@ async function enterDormantSession(
     const alreadyBound = persistedCanon === targetCanon
       || (persistedCanon === null && mode === 'bind' && check.owner === sessionId)
     if (!alreadyBound) return { error: `session ${sessionId} has no live agent` }
-    const targetRun = persistedBound ?? run
-    if (mode === 'bind' && takeover && check.owner && check.owner !== sessionId) {
-      try {
-        releaseOwnerForTakeover(targetRun, check.owner, sessionId)
-      } catch (error) {
-        return { error: `could not transfer ownership of ${targetRun}: ${errorMessageOf(error)}` }
-      }
-    }
     clearHostResetSession(ctx, sessionId)
     if (mode === 'view') markHostViewSession(ctx, sessionId)
     else clearHostViewSession(ctx, sessionId)
     if (mode === 'bind') {
       try {
-        refreshCaseCliShims(targetRun)
+        refreshCaseCliShims(persistedBound ?? run)
       } catch {
         // Best-effort shim refresh never blocks dormant session re-entry.
       }
     }
     const retired = mode === 'view' ? await retireViewersBestEffort(ctx, workspace, sessionId, candidates, activeSessions) : []
-    return { run: targetRun, retired }
+    return { run: persistedBound ?? run, retired }
   } finally {
     disposeObserved(observed)
   }
@@ -1084,17 +1064,10 @@ export function sessionDirectoryOf(ctx: HostWorkspaceContext | null | undefined,
   } catch {
     // Fall through cleanly if the optional service throws.
   }
-  const header = isRecord(session.header) ? session.header : null
-  const headerCwd = typeof header?.cwd === 'string' && header.cwd.trim() !== '' ? header.cwd : null
   if (typeof fromService === 'string' && fromService.length > 0 && isRunDir(fromService)) {
-    const resolvedFrom = path.resolve(fromService)
-    const inWorkspace = headerCwd === null
-      ? true
-      : isRunDir(headerCwd)
-        ? canonicalOrNull(resolvedFrom) === canonicalOrNull(headerCwd)
-        : runInsideWorkspace(resolvedFrom, headerCwd)
-    if (!lstatOrNull(resolvedFrom)?.isSymbolicLink() && inWorkspace) return fromService
+    return fromService
   }
+  const header = isRecord(session.header) ? session.header : null
   const sessionId = presetField(header, 'id') ?? presetField(session, 'id')
   if (sessionId && isHostResetSession(ctx, sessionId)) return null
   try {
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/host/workspace.ts` (`resetSessionWorkspace`)
- `packages/bizsim-pack/src/host/session-link.ts` (`installSessionLink`)
- 来源：Round 7 Hunter #1。
