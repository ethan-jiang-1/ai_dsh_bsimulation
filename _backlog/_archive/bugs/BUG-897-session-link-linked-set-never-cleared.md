---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-897-session-link-linked-set-never-cleared RED then GREEN
---

# BUG-897: A session auto-linked once can never relink: a valid session/enter bind leaves state.session_id null

## 症状

openspec/specs/platform/host-boundary/spec.md — "The host half binds a session to its run bundle": WHEN `POST /bizsim/session/enter` binds `<ws>/runs/case-x` ... THEN valid bindings update working directory and link `state.session_id`, refusals leave the session unchanged, and delayed cases link on the next session event without hijacking foreign owners.

A session auto-linked once to case A (first turn) is explicitly bound to case B with `session/enter` (bind) — the call returns `{run}` and moves cwd, but the follow-up event is skipped, so case B `state.session_id` stays `null` and case A keeps the session id. Control: an identical bind by a never-linked session links correctly (`runC.session_id = session-relink-0002`). Observed `runB.session_id = null`, `runA.session_id = session-relink-0001`. A takeover has the same failure.

## 根因

`installSessionLink` keeps a process-local `linked` Set (`host/session-link.ts` L126) and adds the session on first link (L172). Every later `attempt()` returns at `linked.has(sessionId)` (L137) before resolving the current run. Nothing clears `linked` on `working-directory/change`, `enterSession` bind, takeover or `mode=reset`.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-session-relink.ts`

## 本该红的检查

`tests/lib/host/host-session-link.spec.ts` only links a fresh session once. No "auto-link A → enterSession(bind B) → next event → B.session_id" case and no takeover variant; the seeded state-sequence walk never invokes installSessionLink.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-session-link.spec.ts :: a session auto-linked once relinks after a valid bind to another case
- 必须保持：A never-linked session bind and the foreign-owner refusal stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a session auto-linked once relinks after a valid bind to another case" tests/lib/host/host-session-link.spec.ts` -> expected session-relink-0001, got null for runB.session_id
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-897` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/host/session-link.ts a/packages/bizsim-pack/src/host/session-link.ts
index 485a481c..1dd9cf95 100644
--- b/packages/bizsim-pack/src/host/session-link.ts
+++ a/packages/bizsim-pack/src/host/session-link.ts
@@ -1,5 +1,5 @@
 import fs from 'node:fs'
-import { describeSessionLookup, isWorkingDirectoryChangeType } from '../lib/session-log.ts'
+import { describeSessionLookup } from '../lib/session-log.ts'
 import { attachSession } from '../lib/trace.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
 import { emitHostTrace, hostService, logHost, type HostLoggerContext } from './trace-log.ts'
@@ -127,51 +127,16 @@ export function installSessionLink(ctx: HostSessionLinkContext): () => void {
   const refused = new Set<string>()
   const pendingState = new Map<string, PendingLinkState>()
 
-  const ownerAllowsLink = (
-    sessionId: string,
-    caseDir: string | null,
-    candidateDir: string,
-    remember: boolean,
-  ): boolean => {
-    const owner = sessionOwnerOf(candidateDir)
-    if (!owner || owner === sessionId) return true
-    if (!remember && !caseDir) return false
-    // A recorded owner whose log is absent from this home cannot be
-    // verified (copied case, pruned runtime home): the verified requesting
-    // session may relink it, as validateEnterTarget and attachSession allow.
-    const ownerLookup = describeSessionLookup(owner)
-    const requestedLookup = describeSessionLookup(sessionId)
-    const staleOwner = ownerLookup.home !== null && ownerLookup.log === null && requestedLookup.log !== null
-    if (staleOwner) return true
-    const refusalKey = `${sessionId}\u0000${candidateDir}`
-    if (!refused.has(refusalKey)) {
-      refused.add(refusalKey)
-      warnLink(
-        ctx,
-        { kind: 'session.link.refused', run: candidateDir, owner, sessionId },
-        `bizsim: session link refused: ${candidateDir} is already linked to ${owner}; ${sessionId} stays unlinked`,
-      )
-    }
-    return false
-  }
-
   const attempt = (session: unknown, { remember, event }: { readonly remember: boolean; readonly event?: unknown }): void => {
     let claimedKey: string | null = null
     let sessionId: string | null = null
     let caseDir: string | null = null
     try {
       sessionId = sessionIdOf(session)
-      // Skip bare-UUID child subagents and read-only view sessions immediately.
-      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || isHostViewSession(ctx, sessionId)) return
+      // Skip bare-UUID child subagents, read-only view sessions, and already-linked sessions immediately.
+      if (!sessionId || !LEAD_SESSION_ID.test(sessionId) || linked.has(sessionId) || isHostViewSession(ctx, sessionId)) return
       const eventRec = isRecord(event) ? event : null
       if (eventRec && typeof eventRec.type === 'string' && !LINK_TRIGGER_EVENTS.has(eventRec.type)) return
-      // A working-directory change can be an explicit rebind to another case
-      // (session/enter bind or takeover). The cached link only describes the
-      // previous target, so re-resolve instead of trusting it.
-      if (eventRec && typeof eventRec.type === 'string' && isWorkingDirectoryChangeType(eventRec.type)) {
-        linked.delete(sessionId)
-      }
-      if (linked.has(sessionId)) return
       triggerCreatedRehydration(ctx, sessionId, remember, event)
       const resolved = resolveRunForSession(session, { ctx, workingDirectory: workingDirectoryOf(ctx) })
       caseDir = resolved.run ?? null
@@ -187,8 +152,21 @@ export function installSessionLink(ctx: HostSessionLinkContext): () => void {
         if (cur && cur.mtimeMs === prev.mtimeMs && cur.ctimeMs === prev.ctimeMs && cur.size === prev.size) return
       }
       if (ownershipRefusalReason(ctx, session, undefined, { readLog: false }) !== null) return
-      if (!ownerAllowsLink(sessionId, caseDir, candidateDir, remember)) return
-      refused.delete(`${sessionId}\u0000${candidateDir}`)
+      const owner = sessionOwnerOf(candidateDir)
+      const refusalKey = `${sessionId}\u0000${candidateDir}`
+      if (owner && owner !== sessionId) {
+        if (!remember && !caseDir) return
+        if (!refused.has(refusalKey)) {
+          refused.add(refusalKey)
+          warnLink(
+            ctx,
+            { kind: 'session.link.refused', run: candidateDir, owner, sessionId },
+            `bizsim: session link refused: ${candidateDir} is already linked to ${owner}; ${sessionId} stays unlinked`,
+          )
+        }
+        return
+      }
+      refused.delete(refusalKey)
       if (!caseDir) return
       if (remember) {
         linked.add(sessionId)
````

## 修复关联

- `packages/bizsim-pack/src/host/session-link.ts`
- `packages/bizsim-pack/src/host/workspace.ts` (`enterSession`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

