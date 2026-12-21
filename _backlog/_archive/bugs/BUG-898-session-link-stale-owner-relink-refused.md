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
review_note: backlog:prove-red BUG-898-session-link-stale-owner-relink-refused RED then GREEN
---

# BUG-898: A documented stale-owner relink succeeds at session/enter but the session-link listener refuses to write state.session_id

## 症状

openspec/specs/platform/host-boundary/spec.md — valid bindings update working directory and link `state.session_id`; openspec/specs/run/gates/spec.md — "a session names a stale recorded owner whose log is absent ... THEN ... a verified session may relink the stale owner".

A copied case / pruned home has `state.session_id = session-gone-0001` (no log in this home); a live Lead session with a readable log calls `session/enter` bind → `{run}` success and cwd moved, but `state.session_id` still names the dead owner. `activeLeadCaseDirOf(agent)` returns null, so the bound Lead loses typed tools and the case anchor. Observed `state.session_id after bind = session-gone-0001`, `activeLeadCaseDirOf(agent) = null`.

## 根因

`validateEnterTarget` (`host/workspace.ts` L677) and `attachSession` (`lib/trace.ts` L220/236) implement the `isUnverifiableOwner` stale exception, but `installSessionLink.attempt` (`host/session-link.ts` L157) does `if (owner && owner !== sessionId) return` with no stale exception. The host listener is the only writer of `state.session_id` in the HTTP bind flow, so the valid bind is accepted and never attached.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-session-stale-owner.ts`

## 本该红的检查

`tests/lib/host/session-trace-contract.spec.ts:150` proves stale relink only via `attachSession`; `host-workspace.spec.ts` only proves `enterSession` accepts it. No host sequence: dead owner → `enterSession(bind)` → `working-directory/change` → `state.session_id === live` and `activeLeadCaseDirOf !== null`.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-session-link.spec.ts :: a verified session relinks a stale owner through session/enter
- 必须保持：The live-owner refusal and attachSession stale-relink behaviour stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a verified session relinks a stale owner through session/enter" tests/lib/host/host-session-link.spec.ts` -> expected session-live-0001, got session-gone-0001
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-898` -> RED then GREEN（反向补丁见下）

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
- `packages/bizsim-pack/src/host/workspace.ts`
- `packages/bizsim-pack/src/lib/trace.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

