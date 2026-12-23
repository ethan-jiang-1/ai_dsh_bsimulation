---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-host-parsegap-and-isolation
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1065-cross-workspace-present-receipt-forgery RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1065: recordPresentEvent stamps logs/present.jsonl into foreign-workspace cases

## 症状

Any session (including a read-only viewer or foreign-workspace session) emitting `deliverables/presented` with an absolute path inside another workspace case writes a present receipt into that foreign case `logs/present.jsonl`.

## 根因

`packages/bizsim-pack/src/host/receipts.ts` (`resolvePresentedCaseTarget`, `recordPresentEvent`) calls `findCaseRootForFile(rawPath)` for absolute paths without checking `runInsideWorkspace(caseDir, session.header.cwd)`, `isHostViewSession`, or `origin !== "subagent"`. Boundary: bound writable Lead sessions presenting files inside their own workspace continue stamping receipts.

## 复现

Session on `ws` emits `deliverables/presented` with `files: [{ path: ".../ws2/runs/case-b/deliverables/FINAL.md" }]`:
- `recordPresentEvent(...)` returns `[".../ws2/runs/case-b/logs/present.jsonl"]` and writes the receipt in `ws2`.

## 本该红的检查

`host-receipt.spec.ts` 未覆盖跨 workspace 绝对路径、只读 view session 与 subagent 触发 `deliverables/presented` 的隔离用例。

## 修复编组

- 编组: cluster
- 共同契约: Host `apply_patch` path extraction and fence scope resolution must match `vendor/dsh` `parsePatch` parsing and enforce cross-workspace/symlink containment uniformly.
- 同组: BUG-1062, BUG-1063, BUG-1064, BUG-1065

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `ignores deliverables/presented outside session workspace or from view/subagent sessions`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "ignores deliverables/presented outside session workspace or from view/subagent sessions" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1065-cross-workspace-present-receipt-forgery`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/receipts.ts a/packages/bizsim-pack/src/host/receipts.ts
index 33c63978..1ccc78cd 100644
--- b/packages/bizsim-pack/src/host/receipts.ts
+++ a/packages/bizsim-pack/src/host/receipts.ts
@@ -9,7 +9,7 @@ import { readState } from '../lib/state.ts'
 import { errorMessageOf, isRecord } from '../lib/value.ts'
 import { sessionIdOf } from './session-link.ts'
 import { emitHostTrace, hostService, logHost, type HostLoggerContext } from './trace-log.ts'
-import { isHostViewSession, resolveRunForSession, runInsideWorkspace } from './workspace.ts'
+import { resolveRunForSession } from './workspace.ts'
 
 export interface PresentSkipNotice {
   readonly path: string | null
@@ -24,7 +24,6 @@ export interface RecordPresentInput {
   readonly session: unknown
   readonly event: unknown
   readonly workingDirectory?: unknown
-  readonly ctx?: HostLoggerContext | null | undefined
   readonly onSkip?: ((skip: PresentSkipNotice) => void) | null | undefined
 }
 
@@ -32,25 +31,14 @@ function hasGetMethod(value: unknown): value is { readonly get: (session: unknow
   return isRecord(value) && typeof value.get === 'function'
 }
 
-function caseAllowedForWorkspace(caseDir: string, workspace: string | null): boolean {
-  if (workspace === null) return true
-  if (path.resolve(caseDir) === path.resolve(workspace)) return true
-  return runInsideWorkspace(caseDir, workspace)
-}
-
 function resolvePresentedCaseTarget(
   rawPath: string,
   session: unknown,
   workingDirectory: unknown,
 ): { readonly file: string; readonly caseDir: string } | null {
-  const sessionRec = isRecord(session) ? session : null
-  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
-  const workspace = typeof headerRec?.cwd === 'string' && headerRec.cwd.trim() !== '' ? headerRec.cwd : null
   if (path.isAbsolute(rawPath)) {
     const caseDir = findCaseRootForFile(rawPath)
-    if (!caseDir) return null
-    if (!caseAllowedForWorkspace(caseDir, workspace)) return null
-    return { file: rawPath, caseDir }
+    return caseDir ? { file: rawPath, caseDir } : null
   }
   const bases: unknown[] = []
   if (hasGetMethod(workingDirectory)) {
@@ -60,14 +48,14 @@ function resolvePresentedCaseTarget(
       /* ignore unreadable workingDirectory */
     }
   }
+  const sessionRec = isRecord(session) ? session : null
+  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
   bases.push(headerRec?.cwd, resolveRunForSession(session, { allowSingle: false }).run)
   for (const base of bases) {
     if (typeof base !== 'string' || base.trim() === '') continue
     const candidate = path.resolve(base, rawPath)
     const caseDir = findCaseRootForFile(candidate)
-    if (!caseDir) continue
-    if (!caseAllowedForWorkspace(caseDir, workspace)) continue
-    return { file: candidate, caseDir }
+    if (caseDir) return { file: candidate, caseDir }
   }
   return null
 }
@@ -83,7 +71,6 @@ export function recordPresentEvent({
   session,
   event,
   workingDirectory = null,
-  ctx = null,
   onSkip = null,
 }: RecordPresentInput): ContainedPath[] {
   const eventRec = isRecord(event) ? event : null
@@ -91,12 +78,8 @@ export function recordPresentEvent({
   const data = isRecord(eventRec.data) ? eventRec.data : null
   const files: unknown[] | null = data && Array.isArray(data.files) ? data.files : null
   if (!files) return []
-  const sessionRec = isRecord(session) ? session : null
-  const headerRec = sessionRec && isRecord(sessionRec.header) ? sessionRec.header : null
-  if (sessionRec?.origin === 'subagent' || headerRec?.origin === 'subagent') return []
   const sessionId = sessionIdOf(session)
   if (typeof sessionId !== 'string' || sessionId.trim() === '') return []
-  if (ctx && isHostViewSession(ctx, sessionId)) return []
   const written: ContainedPath[] = []
   const skipped: PresentSkipNotice[] = []
   for (const entry of files) {
@@ -149,7 +132,7 @@ export function installPresentReceipts(ctx: HostReceiptContext): unknown {
   const dispose = ctx.on('session/event', (session, event) => {
     try {
       const workingDirectory = hostService(ctx, 'workingDirectory')
-      recordPresentEvent({ session, event, workingDirectory, ctx, onSkip: warnSkip })
+      recordPresentEvent({ session, event, workingDirectory, onSkip: warnSkip })
     } catch (error) {
       try {
         warnSkip({ path: null, error: errorMessageOf(error) })
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/host/receipts.ts` (`resolvePresentedCaseTarget`, `recordPresentEvent`)
- 来源：Round 7 Hunter #1（RE-31 `ToFu` 语义越界写副作用审计）。
