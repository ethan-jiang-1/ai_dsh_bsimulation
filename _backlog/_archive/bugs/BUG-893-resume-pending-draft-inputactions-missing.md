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
review_note: backlog:prove-red BUG-893-resume-pending-draft-inputactions-missing RED then GREEN
---

# BUG-893: resumePendingCaseInChat never inserts the pending-HITL draft: the real DSH ctx has no inputActions service

## 症状

openspec/specs/cockpit/ui/spec.md — "the dock renders a calm read-only handoff banner with at most 2 actions (open brief or resume pending HITL ...)" and the accepted design: "Ensure `resumePendingCaseInChat` creates a Lead session and invokes `/bizsim/session/enter { mode: 'bind', takeover: true }` before opening the session and inserting the draft"; UI/UX Contract: "Resume pending HITL ... + inserts draft".

Clicking "Continue in new session" creates and binds a Lead session, then the composer stays empty. On the real composed DSH client `ctx.get('inputActions') === undefined` (observed: `direct= undefined undefined`, `ctx keys matching /input/: []`), so `if (inputActions && typeof inputActions.insertText === 'function')` is false and `viewer.resumePendingDraft` is never inserted. The local `(sid, text)` type assertion also contradicts the real DSH `InputActions.insertText(text, span)`, which is a slot prop (shell.actions), not a ctx service.

## 根因

`client/contract/viewer-lock.ts` L341-346 reads `ctx.get('inputActions')` with a local assertion and L374-379/390-394 calls `inputActions.insertText(sid, draft)`. Real DSH `InputActions` is passed as the `inputActions` slot prop on `shell.actions` (`vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` L277-293; `apply.ts` L320/331), not a ctx service. The branch is silently skipped; the new Lead session is created but has no draft.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.whole.poc.config.ts runtime/round3-hunt/client-contract/input-actions-service.vitest.ts --reporter=verbose`

## 本该红的检查

`tests/contracts/cockpit-client-interactions.spec.ts` L1373 and `tests/contracts/dsh-whole-client-decision.vitest.ts` L978 use a fake ctx that stuffs `ctx.get('inputActions')` or only take the startSession branch. No whole-client assertion checks that the new session's composer draft equals the localized prompt. `dsh-client-contracts.spec.ts` only checks member call arity, not that `ctx.get('inputActions')` is a real service.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client-decision.vitest.ts :: resume pending HITL inserts the localized draft into the real composer
- 必须保持：startSession branch and the read-only viewer flow stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "resume pending HITL inserts the localized draft into the real composer" tests/contracts/dsh-whole-client-decision.vitest.ts` -> expected '' to contain '/ws/runs/case-h2'（real composer draft 为空）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-893` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/client/contract/types.ts a/packages/bizsim-pack/src/client/contract/types.ts
index 6c5c9f0a..c846b7ae 100644
--- b/packages/bizsim-pack/src/client/contract/types.ts
+++ a/packages/bizsim-pack/src/client/contract/types.ts
@@ -84,8 +84,6 @@ export interface SessionsService {
   list?: StoreList<SessionsSnapshot> | undefined
   create?: ((opts: { workspaceId?: string; cwd?: string; agentPreset?: string }) => Promise<string> | string) | undefined
   refreshProjections?: ((sessionId: string) => Promise<void> | void) | undefined
-  /** Live retained Session generation; the DSH composer draft is addressed by this binding. */
-  binding?: ((id: string) => unknown) | undefined
 }
 
 export interface WorkspaceItem {
@@ -572,16 +570,6 @@ export interface ClientPluginContext {
   conversation?: {
     blocks?: { set: (id: string, value: ComposerBlockState | undefined) => void } | undefined
     resolveDraftAttachments?: ((ids: readonly string[]) => readonly DraftAttachment[]) | undefined
-    input?: {
-      requestDraftInitialization?: (
-        binding: unknown,
-        options: {
-          prompt?: string | undefined
-          clearPreviousDraft?: boolean | undefined
-          whenDraftExists?: 'replace' | 'append' | 'keep' | undefined
-        },
-      ) => 'applied' | 'preserved' | 'blocked'
-    } | undefined
   } | undefined
   get?: ((name: string) => unknown) | undefined
   inject?: ((deps: readonly string[], fn: (scope: ClientPluginContext) => void) => void) | undefined
diff --git b/packages/bizsim-pack/src/client/contract/viewer-lock.ts a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
index 9f3ff9a6..80619a02 100644
--- b/packages/bizsim-pack/src/client/contract/viewer-lock.ts
+++ a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
@@ -311,29 +311,6 @@ export function installReadOnlyViewerComposerLock(ctx: Partial<ClientPluginConte
   }
 }
 
-/**
- * Put the resume draft into the real DSH composer. `conversation.input` is the
- * per-session input registry (a SessionInputResolver): the draft is addressed
- * by the retained Session binding, not by a ctx service.
- */
-function requestResumeDraft(
-  ctx: ClientPluginContext | null | undefined,
-  sessions: ClientPluginContext['sessions'] | null,
-  sessionId: string,
-  draft: string,
-): void {
-  if (!sessions || typeof sessions.binding !== 'function') return
-  const conversation = ctx && (
-    ctx.conversation
-    ?? (typeof ctx.get === 'function' ? (ctx.get('conversation') as ClientPluginContext['conversation']) : undefined)
-  )
-  const input = conversation?.input
-  if (!input || typeof input.requestDraftInitialization !== 'function') return
-  const binding = sessions.binding(sessionId)
-  if (!binding) return
-  input.requestDraftInitialization(binding, { prompt: draft, whenDraftExists: 'replace' })
-}
-
 export function resumePendingCaseInChat(
   ctx: ClientPluginContext | null | undefined,
   runPath: string | null | undefined,
@@ -363,6 +340,9 @@ export function resumePendingCaseInChat(
   if (!question) draft = draft.replace(/[:\uFF1A]\s*$/, '')
   const uiWorkspace = ctx && (typeof ctx.get === 'function' ? (ctx.get('uiWorkspace') as ClientPluginContext['uiWorkspace']) : ctx.uiWorkspace)
   const sessions = ctx && (ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined))
+  const inputActions = ctx && (typeof ctx.get === 'function' ? ctx.get('inputActions') : undefined) as {
+    insertText?: ((sid: string, text: string) => void) | undefined
+  } | undefined
   if (sessions && typeof sessions.create === 'function' && uiWorkspace && typeof uiWorkspace.openSession === 'function') {
     const createSession = sessions.create.bind(sessions)
     const openSession = uiWorkspace.openSession.bind(uiWorkspace)
@@ -393,7 +373,9 @@ export function resumePendingCaseInChat(
           : Promise.resolve(sessionId))
           .then((sid) => {
             openSession(sid)
-            requestResumeDraft(ctx, sessions, sid, draft)
+            if (inputActions && typeof inputActions.insertText === 'function') {
+              inputActions.insertText(sid, draft)
+            }
             return sid
           })
       })
@@ -407,7 +389,9 @@ export function resumePendingCaseInChat(
   }
   if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
     return Promise.resolve(uiWorkspace.openWorkspace(wsId, (sid) => {
-      requestResumeDraft(ctx, sessions, sid, draft)
+      if (inputActions && typeof inputActions.insertText === 'function') {
+        inputActions.insertText(sid, draft)
+      }
     }, { agentPreset: 'lead' }))
   }
   return Promise.reject(new Error(tr(translate, 'cases.noService')))
````

## 修复关联

- `packages/bizsim-pack/src/client/contract/viewer-lock.ts`
- `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` (read-only contract)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

