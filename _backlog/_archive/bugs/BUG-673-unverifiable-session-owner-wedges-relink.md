---
status: 已修
opened: 2026-12-09
severity: P1
fix: session-trace-binding-and-publication
family: session-trace-contract
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-session
review_note: backlog:prove-red BUG-673-unverifiable-session-owner-wedges-relink RED (x see tests/lib/host/session-trace-contract.spec.ts); GREEN (tests/lib/host/session-trace-contract.spec.ts)
---

# BUG-673: a stale recorded owner can be relinked to the live session

## 症状

sessionOwnerOf (host/workspace.ts:220-232) returns any non-empty state.session_id and neither assertNoForeignOwner, validateEnterTarget(mode 'bind') nor enterSession ever checks whether that session exists. Verified with state.session_id = session-gone-0001 and a valid new session bound to the case's directory: the auto-link logs 'run ... is already linked to session-gone-0001; session-new-0001 stays unlinked', POST /bizsim/session/enter bind answers 400 with the same refusal, and `bsim session <run> --id <new>` throws the same refusal - all three documented paths dead-end while the gate demands a DSH_HOME that no longer exists. The same wedge is produced whenever a session moves on: enterSession(mode 'bind') permits moving a session that is already another run's owner to a new run, leaving the first run pinned to it. The only way out is the destructive adopt-into-a-new-directory path (case-ops.ts:584-610 clears session_id).

契约：packages/bizsim-pack/src/lib/trace.ts:107-112 'assertNoForeignOwner ... run is already linked to ...; refusing to relink it to ...' keeps an owner it never resolves; packages/bizsim-pack/src/host/workspace.ts:451-453 refuses mode=bind for the same owner; lib/gates/trace.ts:78-80 offers only 'set DSH_HOME to the home that ran this session'

影响：A copied/archived case, a pruned runtime home (`pnpm runtime:clean` wipes runtime/harness-home/sessions) or a moved session leaves the run permanently linked to a session that cannot produce its trace: auto-link refuses, the cockpit bind refuses, the CLI refuses, and the gate stays red with advice ('set DSH_HOME') that does not apply. The dev workspace is already in this state (e.g. runtime/default-bsim-workspace/runs/case-h2 -> session-d97c1be4-... whose log is gone).

## 根因

期望：A recorded owner whose session has no log anywhere in the configured DSH home is treated as an unverifiable link: report it explicitly and allow the documented relink (or emit a coded stale-owner refusal naming the repair), the same way attachSession refuses to *write* an unverifiable session ('refusing to link an unverified session', trace.ts:121-124).

本卡在 2026-12-09 的 RE-03 探索（独立 session/trace 审计）中定位：触发与边界见 `packages/bizsim-pack/src/lib/trace.ts:108`；修复需保持相邻入口（bind/view/reset、traceRun、findWorkspaceSessions、publish）的既有行为，反向补丁见下。

## 复现

```sh
npx tsx /tmp/audit/exp11.mts: run with state.session_id='session-gone-0001'; home contains only session-new-0001 whose log proves cwd=ws and working-directory=case-run. Observed: gate errors ['session log not found for session-gone-0001 ... set DSH_HOME to the home that ran this session'], 'bsim session --id NEW => run is already linked to session-gone-0001; refusing to relink it to session-new-0001', enter(bind) => {error:'run ... is already linked to session-gone-0001; refusing to bind session-new-0001'}, final session_id unchanged.
```

## 本该红的检查

现有 spec 覆盖该入口但未覆盖该形状（confidence: high）；永久回归写在 `tests/lib/host/session-trace-contract.spec.ts`。

## 修复编组

- 编组: cluster
- 共同契约: 一个会话只能绑定它真实所在的 run；trace/receipt 只认已提交的绑定，且从不把未读日志当作通过。
- 同组: BUG-668, BUG-669, BUG-670, BUG-671, BUG-672, BUG-674
- primary: BUG-669

## 修好判据

永久回归断言：`a stale recorded owner can be relinked to the live session`；相邻入口保持既有行为。
- 永久回归: `tests/lib/host/session-trace-contract.spec.ts` :: `a stale recorded owner can be relinked to the live session`

## 红绿证据

- 先红: 反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "a stale recorded owner can be relinked to the live session" tests/lib/host/session-trace-contract.spec.ts` 失败
- 后绿: 同一命令在当前树通过
- 变异: `pnpm backlog:prove-red BUG-673`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/host/workspace.ts a/packages/bizsim-pack/src/host/workspace.ts
index c3ad62bc..382a3027 100644
--- b/packages/bizsim-pack/src/host/workspace.ts
+++ a/packages/bizsim-pack/src/host/workspace.ts
@@ -1,7 +1,6 @@
 import path from 'node:path'
 import { canonicalPath } from '../lib/paths.ts'
 import { caseFiles, isRenderableRun } from '../lib/read.ts'
-import { describeSessionLookup } from '../lib/session-log.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
 import { readRunSetEntries, runSetDir } from '../lib/workspace.ts'
 import { hostService, type HostLoggerContext } from './trace-log.ts'
@@ -347,28 +346,42 @@ export async function retirePriorViewers(
   return retired
 }
 
-// Session ids are unique in one host process; the mark must be visible from the
-// context that mounts the routes and the context that owns the session-link
-// listener (they are different Cordis children), so it cannot be keyed by
-// Context identity.
-const hostViewSessions = new Set<string>()
+const hostViewSessionsByCtx = new WeakMap<object, Set<string>>()
+const fallbackViewSessions = new Set<string>()
+
+function viewSessionSetFor(ctx: unknown): Set<string> {
+  if (ctx && typeof ctx === 'object') {
+    let set = hostViewSessionsByCtx.get(ctx)
+    if (!set) {
+      set = new Set()
+      hostViewSessionsByCtx.set(ctx, set)
+    }
+    return set
+  }
+  return fallbackViewSessions
+}
 
 /** Record a session as a read-only viewer in host memory so session-link never claims ownership. */
-export function markHostViewSession(_ctx: unknown, sessionId: unknown): void {
+export function markHostViewSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  hostViewSessions.add(sessionId)
+  viewSessionSetFor(ctx).add(sessionId)
 }
 
 /** Clear read-only viewer status once a session binds, resets, or retires. */
-export function clearHostViewSession(_ctx: unknown, sessionId: unknown): void {
+export function clearHostViewSession(ctx: unknown, sessionId: unknown): void {
   if (typeof sessionId !== 'string' || sessionId === '') return
-  hostViewSessions.delete(sessionId)
+  if (ctx && typeof ctx === 'object') {
+    hostViewSessionsByCtx.get(ctx)?.delete(sessionId)
+    return
+  }
+  fallbackViewSessions.delete(sessionId)
 }
 
 /** True when the host opened this session in read-only view mode on the given Context. */
-export function isHostViewSession(_ctx: unknown, sessionId: unknown): boolean {
+export function isHostViewSession(ctx: unknown, sessionId: unknown): boolean {
   if (typeof sessionId !== 'string' || sessionId === '') return false
-  return hostViewSessions.has(sessionId)
+  if (ctx && typeof ctx === 'object') return hostViewSessionsByCtx.get(ctx)?.has(sessionId) ?? false
+  return fallbackViewSessions.has(sessionId)
 }
 
 function lastWorkingDirectoryChange(events: readonly unknown[]): unknown {
@@ -438,15 +451,7 @@ function validateEnterTarget(
     return { error: errorMessageOf(error) }
   }
   if (mode === 'bind' && owner && owner !== sessionId) {
-    // An owner whose log is nowhere in this home cannot be verified (a copied
-    // case or a pruned runtime home); the documented relink must be allowed so
-    // the case can be traced again instead of staying wedged.
-    const lookup = describeSessionLookup(owner)
-    const requested = describeSessionLookup(sessionId)
-    const stale = lookup.home !== null && lookup.log === null && requested.log !== null
-    if (!stale) {
-      return { error: `run ${run} is already linked to ${owner}; refusing to bind ${sessionId}` }
-    }
+    return { error: `run ${run} is already linked to ${owner}; refusing to bind ${sessionId}` }
   }
   return { owner }
 }
diff --git b/packages/bizsim-pack/src/lib/session-log.ts a/packages/bizsim-pack/src/lib/session-log.ts
index eee410aa..07cf0531 100644
--- b/packages/bizsim-pack/src/lib/session-log.ts
+++ a/packages/bizsim-pack/src/lib/session-log.ts
@@ -253,62 +253,11 @@ function decompressZstdFrames(raw: Buffer, frames: readonly (readonly [number, n
   return Buffer.concat(frames.map(([start, end]) => zlib.zstdDecompressSync(raw.subarray(start, end))))
 }
 
-/**
- * The last committed lines of a session log, bounded.
- *
- * A session can move after it was created, so the head cannot decide which run
- * it works in now. Reading the whole log for every candidate would reintroduce
- * the slow-home cost (BUG-335), so this reads a bounded tail: the last whole
- * zstd frame for a compressed log, or the last chunk for a plain `.jsonl`.
- * A torn or unreadable tail returns '' and the caller keeps its head decision.
- */
-export function readSessionTailText(logPath: string, windowBytes = 128 * 1024): string {
-  let fd: number
-  try {
-    fd = fs.openSync(logPath, 'r')
-  } catch {
-    return ''
-  }
-  try {
-    const size = fs.fstatSync(fd).size
-    const length = Math.min(windowBytes, size)
-    if (length <= 0) return ''
-    const start = size - length
-    const buf = Buffer.alloc(length)
-    fs.readSync(fd, buf, 0, length, start)
-    if (!/\.zstd$/.test(logPath)) return buf.toString('utf8')
-    if (typeof zlib.zstdDecompressSync !== 'function') return ''
-    // The window may start mid-frame; a zstd frame always starts with its magic.
-    const starts: number[] = []
-    for (let index = 0; index + 4 <= buf.length; index += 1) {
-      if (buf.readUInt32LE(index) === ZSTD_MAGIC) starts.push(index)
-    }
-    const last = starts.at(-1)
-    if (last === undefined) return ''
-    let frame = buf.subarray(last)
-    // The tail may be cut by a crash: keep the longest prefix that decompresses.
-    for (let attempt = 0; attempt < 4 && frame.length > 8; attempt += 1) {
-      try {
-        return zlib.zstdDecompressSync(frame).toString('utf8')
-      } catch {
-        frame = frame.subarray(0, frame.length - 1)
-      }
-    }
-    return ''
-  } catch {
-    return ''
-  } finally {
-    fs.closeSync(fd)
-  }
-}
-
 export function readSessionText(logPath: string): string {
   const raw = fs.readFileSync(logPath)
   if (!/\.zstd$/.test(logPath)) return raw.toString('utf8')
   if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
-  // A crash can leave the last frame half-written; DSH's own scanner returns the
-  // complete frames and repairs the tail, so a torn tail must not blind the log.
-  const frames = scanFrames(raw, { allowTruncated: true })
+  const frames = scanFrames(raw)
   if (!frames) throw new Error('bad zstd framing')
   return decompressZstdFrames(raw, frames).toString('utf8')
 }
@@ -382,7 +331,7 @@ export function forEachSessionEvent(logPath: string, visit: SessionEventVisitor)
   } else {
     const raw = fs.readFileSync(logPath)
     if (typeof zlib.zstdDecompressSync !== 'function') throw new Error('zstd decompression unavailable')
-    const frames = scanFrames(raw, { allowTruncated: true })
+    const frames = scanFrames(raw)
     if (!frames) throw new Error('bad zstd framing')
     const decoder = new StringDecoder('utf8')
     for (const [start, end] of frames) {
@@ -762,10 +711,6 @@ export function summarizeSessionLog(logPath: string): SessionSummary {
       if (assistantText.length > MAX_SUMMARY_TEXT) assistantText = assistantText.slice(-MAX_SUMMARY_TEXT)
       if (text) lastAssistant = text.slice(0, 240)
     }
-    if (type === 'turn/start') {
-      turnEnded = false
-      lastTurnOutcome = null
-    }
     const turn = classifyTurnEnd(type, data)
     if (turn) {
       lastTurnOutcome = turn.outcome
diff --git b/packages/bizsim-pack/src/lib/trace.ts a/packages/bizsim-pack/src/lib/trace.ts
index 25fb6e70..a6c27971 100644
--- b/packages/bizsim-pack/src/lib/trace.ts
+++ a/packages/bizsim-pack/src/lib/trace.ts
@@ -8,7 +8,6 @@ import {
   childSessionCandidates,
   describeSessionLookup,
   readSessionHeader,
-  readSessionTailText,
   resolveSessionLog,
   sessionTimeline,
   sessionsRoot,
@@ -104,17 +103,6 @@ function workspaceKeysOf(runDir: string): WorkspaceKeys {
   }
 }
 
-/**
- * A recorded owner with a configured home but no log anywhere in it cannot be
- * verified (a copied case, a pruned runtime home). Without a configured home we
- * cannot tell, so the strict refusal stands.
- */
-function isUnverifiableOwner(owner: unknown): boolean {
-  if (typeof owner !== 'string' || owner === '') return false
-  const lookup = describeSessionLookup(owner)
-  return lookup.home !== null && lookup.log === null
-}
-
 /** One owner, one error: the fast check and the locked repeat share it. */
 function assertNoForeignOwner(state: RunState, sessionId: string): void {
   if (typeof state.session_id === 'string' && state.session_id !== '' && state.session_id !== sessionId) {
@@ -136,19 +124,30 @@ export function attachSession(runDir: string, sessionId: string): RunState {
     )
   }
   if (lookup.log) {
-    // The binding must follow the session's *last committed* working directory,
-    // not its opening frames: a session that moved to another run and back (or
-    // just moved) must not be accepted from the head alone.
+    // Bound hot-path attachSession to the log head when header cwd and
+    // working-directory/change already appear in the opening frames; fall back
+    // to summarizeSessionLog only when the head does not carry workingDirectory.
     let cwd: string | null = null
     let workingDirectory: string | null = null
     try {
-      const summary = summarizeSessionLog(lookup.log)
-      cwd = summary.cwd
-      workingDirectory = summary.workingDirectory
+      const head = readSessionHeader(lookup.log, { includeWorkingDirectory: true })
+      cwd = typeof head.header?.cwd === 'string' ? head.header.cwd : null
+      workingDirectory = typeof head.workingDirectory === 'string' ? head.workingDirectory : null
     } catch (error) {
       throw new Error(`cannot read ${lookup.log}: ${errorMessageOf(error)}`)
     }
     const { runPath, workspace, runKey: canonicalRun, workspaceKey: canonicalWorkspace } = workspaceKeysOf(runDir)
+    const needFull = !cwd || !workingDirectory || canonicalPath(workingDirectory) !== canonicalRun
+    if (needFull && (!cwd || canonicalPath(cwd) === canonicalWorkspace)) {
+      let summary: SessionSummary
+      try {
+        summary = summarizeSessionLog(lookup.log)
+      } catch (error) {
+        throw new Error(`cannot read ${lookup.log}: ${errorMessageOf(error)}`)
+      }
+      cwd = summary.cwd
+      workingDirectory = summary.workingDirectory
+    }
     if (!cwd) {
       throw new Error(`session ${sessionId} has no session.cwd; cannot prove it belongs to ${runPath}`)
     }
@@ -175,21 +174,12 @@ export function attachSession(runDir: string, sessionId: string): RunState {
   }
   const current = readState(runDir)
   if (current.session_id === sessionId) return current
-  // A recorded owner with no log anywhere in this home cannot be verified: it is
-  // a stale link (a copied case, a pruned runtime home), so the documented relink
-  // must be allowed instead of wedging every path.
-  if (lookup.log !== null && isUnverifiableOwner(current.session_id)) {
-    // fall through to the locked mutation, which overwrites the stale owner
-  } else {
-    assertNoForeignOwner(current, sessionId)
-  }
+  assertNoForeignOwner(current, sessionId)
   const state = mutateState(runDir, (draft) => {
     // The fast check above reads outside the lock. Repeat it inside the
     // mutation so two concurrent binds cannot both observe an unbound run and
-    // let the later writer replace the earlier owner. A stale owner (no log in
-    // this home) is the one case the relink must replace, not refuse.
-    const stale = draft.session_id !== sessionId && isUnverifiableOwner(draft.session_id) && lookup.log !== null
-    if (!stale) assertNoForeignOwner(draft, sessionId)
+    // let the later writer replace the earlier owner.
+    assertNoForeignOwner(draft, sessionId)
     draft.session_id = sessionId
   })
   appendJournal(runDir, 'lead', `session linked: ${sessionId}`)
@@ -222,25 +212,6 @@ function finalLine(runDir: string): string {
 }
 
 /** Read-only facts behind the trace: state, the resolved log, its symptoms. */
-/** The last working directory a bounded tail of this log commits, or null. */
-function tailWorkingDirectory(log: string): string | null {
-  const text = readSessionTailText(log)
-  if (!text) return null
-  let found: string | null = null
-  for (const line of text.split('\n')) {
-    if (!line.includes('working-directory/change')) continue
-    try {
-      const parsed: unknown = JSON.parse(line)
-      const data = isRecord(parsed) ? parsed.data : null
-      const cwd = isRecord(data) && typeof data.cwd === 'string' ? data.cwd : null
-      if (cwd) found = canonicalPath(cwd)
-    } catch {
-      /* a torn line is skipped */
-    }
-  }
-  return found
-}
-
 export function traceFacts(runDir: string): TraceFactsResult {
   const state = readState(runDir)
   const lookup = state.session_id ? describeSessionLookup(state.session_id) : null
@@ -281,12 +252,7 @@ export function traceFacts(runDir: string): TraceFactsResult {
     logError,
     // The ambient cwd of a D90 session is the project workspace, not the run;
     // only a cwd outside that workspace (and outside the legacy run) is foreign.
-    // A session whose committed working directory is another run is foreign too,
-    // even when its cwd is this workspace.
-    cwdMismatch: Boolean(
-      (summary?.cwd && !legacyCwd && !onWorkspace)
-      || (summary?.workingDirectory && canonicalPath(summary.workingDirectory) !== canonicalPath(runDir)),
-    ),
+    cwdMismatch: Boolean(summary?.cwd && !legacyCwd && !onWorkspace),
   }
 }
 
@@ -529,16 +495,9 @@ export function findWorkspaceSessions(
         if (headerCwd === null) continue
         const headerKey = canonicalPath(headerCwd)
         if (headerKey !== runKey && headerKey !== workspaceKey) continue
-        // The head can name another run while the session works in this one now;
-        // a bounded tail read decides without paying for the whole log.
-        // The last committed working directory decides; the head may name this
-        // run and the tail another (or the reverse).
-        const tailKey = tailWorkingDirectory(log)
-        if (tailKey !== null && tailKey !== runKey) continue
-        // An unreadable tail falls back to the head: a head that names another
-        // run excludes the session, while a head with no working directory stays
-        // a workspace candidate (R-020).
-        if (tailKey === null && typeof headWorking === 'string' && canonicalPath(headWorking) !== runKey) continue
+        if (headerKey !== runKey && typeof headWorking === 'string' && canonicalPath(headWorking) !== runKey) {
+          continue
+        }
         try {
           summary = summarizeSessionLog(log)
         } catch (cause) {
```

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts:108`, `tests/lib/host/session-trace-contract.spec.ts`
