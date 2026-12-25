---
status: 已修
opened: 2026-12-25
severity: P1
source: e2e
fix: resume-session-mode-truth
family: client-derived-state-stale
review: agent
reviewed: 2026-12-25
reviewer: agent
review_note: 自审 + 测试：isResumed session-mode 用例 + strict-context matrix 9 passed；真实 sandbox GUI 复验 composer 有 draft 且可编辑；test:spec/test:e2e 超时文件降载重跑通过；test:client:whole 46 passed；test:page exit 0；pnpm backlog:prove-red BUG-1201 → RED → GREEN。
---

# BUG-1201: 「在新建对话中继续回答」新建的空白 run-bound 会话被锁成 readonly，composer 仍不可用

## 症状

同一个点击后，新会话确实被打开（`data-conversation-session` 是新 session id），但：

- `[role=textbox]` 仍 `aria-disabled="true"`，`data-placeholder` 是「当前为历史案件只读复盘模式…」；
- 页面仍渲染「历史案件 · 只读复盘」横幅和「在新建对话中继续回答」按钮；
- 用户无法在“新对话”里发消息继续回答——横幅又给同一个按钮，形成循环。

契约：`openspec/specs/cockpit/ui/spec.md` 的 "Case session binding..." 把 blank 且 bound 的会话定义为 transient read-only viewer；`tests/contracts/cockpit-view-model.spec.ts` 固定 blank+run-bound → readonly_viewer。但 `resumePendingCaseInChat` 新建的正是一个 blank 的 lead session，再 `session/enter` bind 到 run。

## 根因

`resumePendingCaseInChat` 用 `sessions.create` 建 blank lead session，再 `POST /bizsim/session/enter {mode:'bind', takeover:true}` 把 workingDirectory 指到 run。`deriveSessionMode` 对 `blank && isRunBoundWorkingDir(wd, cwd)` 一律返回 `readonly_viewer`；`sessionCapabilities('readonly_viewer').lockComposer === true`；`installReadOnlyViewerComposerLock.sync()` 对每个 blank summary 用这个 predicate，所以新会话的 composer 被锁。draft 即使插入也发不出去。

boundary：Cases「打开」产生的 transient viewer 仍必须只读；未绑 run 的 blank_intake 新会话仍必须可写。

## 复现

同 BUG-1200 的点击（`pnpm dev:gui --e2e` → 打开 `case-story-draft` → 点「在新建对话中继续回答」）；之后读 `[role=textbox]` 的 `aria-disabled` / `data-placeholder`，页面仍是「历史案件 · 只读复盘」横幅。
本轮探针 `runtime/story-2026-12-25/probe-resume4.ts`。

## 本该红的检查

`tests/contracts/dsh-whole-client-decision.vitest.ts` 的 resume 用例只断言 draft 进入 `ctx.conversation.input`，没断言同一 session 的 composer 没有被 `installReadOnlyViewerComposerLock` 锁住（`aria-disabled` / composerBlock）。view-model 用例固定了 blank+run-bound→readonly_viewer，但没有「resume 出来的会话必须可编辑」这一行。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 不并组: BUG-1200 是同一用户流程里的另一个契约（strict-context service 读，family host-contract-assumption）；按 bug-fix 方法不并组，另开 change

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: client-derived-state-stale
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/contracts/cockpit-view-model.spec.ts
- 局部补丁理由: none: 已升格到 session-mode 输入矩阵

## 修好判据

- 永久回归: `tests/contracts/cockpit-view-model.spec.ts` :: `a resumed blank run-bound session stays editable instead of readonly_viewer`
- boundary: `tests/contracts/cockpit-view-model.spec.ts` 的 blank+run-bound→readonly_viewer 分类保持；Cases 打开的 viewer 仍被锁。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a resumed blank run-bound session stays editable instead of readonly_viewer" tests/contracts/cockpit-view-model.spec.ts` -> 未修代码返回 `readonly_viewer`（reverse patch applied）
- 后绿: 同一命令 -> 1 passed
- 变异: `pnpm backlog:prove-red BUG-1201-resume-blank-session-locked-readonly` → RED → GREEN

```diff
diff --git b/packages/bizsim-pack/src/client/ambient/ambient.tsx a/packages/bizsim-pack/src/client/ambient/ambient.tsx
index 48dbc5da..cebdddd6 100644
--- b/packages/bizsim-pack/src/client/ambient/ambient.tsx
+++ a/packages/bizsim-pack/src/client/ambient/ambient.tsx
@@ -29,7 +29,6 @@ import {
 } from '../contract/types.ts'
 import { deriveStageSpine } from '../contract/stage-spine.ts'
 import { deriveCaseViewModel } from '../contract/view-model.ts'
-import { isResumedSession } from '../contract/viewer-lock.ts'
 
 let latestTurnBySession: Record<string, number> = {}
 let turnListenersBySession: Record<string, (() => void)[]> = {}
@@ -239,7 +238,6 @@ export function CaseProgressDock(props: {
     view,
     projection: p,
     session: props.session ?? hookSession,
-    isResumed: isResumedSession(props.sessionId),
     cwd,
     wsConnected,
     userQuestions,
diff --git b/packages/bizsim-pack/src/client/contract/intake-actions.tsx a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
index 2fb5768f..e36891f1 100644
--- b/packages/bizsim-pack/src/client/contract/intake-actions.tsx
+++ a/packages/bizsim-pack/src/client/contract/intake-actions.tsx
@@ -16,7 +16,7 @@ import {
   type Translator,
 } from './types.ts'
 import { deriveSessionMode, sessionCapabilities } from './view-model.ts'
-import { isResumedSession, isViewSession, subscribeViewSessions } from './viewer-lock.ts'
+import { isViewSession, subscribeViewSessions } from './viewer-lock.ts'
 
 export interface IntakeImportResult {
   sourceName?: string | undefined
@@ -365,7 +365,6 @@ export function canShowBlankIntake(opts: {
   return sessionCapabilities(deriveSessionMode({
     session: { blank: true },
     isViewed: isViewSession(opts.sid),
-    isResumed: isResumedSession(opts.sid),
     workingDirectory: wd,
     cwd: opts.cwd,
     projection: opts.view?.data ?? null,
diff --git b/packages/bizsim-pack/src/client/contract/view-model.ts a/packages/bizsim-pack/src/client/contract/view-model.ts
index e69a183b..ec8cd595 100644
--- b/packages/bizsim-pack/src/client/contract/view-model.ts
+++ a/packages/bizsim-pack/src/client/contract/view-model.ts
@@ -80,7 +80,6 @@ export function isRunBoundWorkingDir(workingDirectory?: string | null, cwd?: str
 export function deriveSessionMode(options?: {
   session?: SessionSummary | null | undefined
   isViewed?: boolean | undefined
-  isResumed?: boolean | undefined
   workingDirectory?: string | undefined
   cwd?: string | undefined
   projection?: ProjectionData | null | undefined
@@ -95,16 +94,12 @@ export function deriveSessionMode(options?: {
   const isBlank = session?.blank === true
   const projection = opts.projection ?? null
   const hasProjectionRun = Boolean(projection?.run)
-  // A resume session (created by `resumePendingCaseInChat`) is blank and bound
-  // to a run, exactly like a read-only viewer. The explicit resumed marker is
-  // the only difference: it must stay editable or the resume flow dead-ends.
-  const isResumed = opts.isResumed === true
   const isReadonly = opts.readonly
-    || (isBlank && !isResumed && (opts.isViewed || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun))
+    || (isBlank && (opts.isViewed || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun))
   if (isReadonly) {
     return hasResumablePendingHitl(projection) ? 'readonly_resumable_hitl' : 'readonly_viewer'
   }
-  return isBlank && !isResumed ? 'blank_intake' : 'live_case'
+  return isBlank ? 'blank_intake' : 'live_case'
 }
 
 export function sessionCapabilities(mode?: string | null): SessionCapabilities {
@@ -185,7 +180,6 @@ export function deriveCaseViewModel(options?: {
   studioError?: string | null | undefined
   session?: SessionSummary | null | undefined
   isViewed?: boolean | undefined
-  isResumed?: boolean | undefined
   workingDirectory?: string | undefined
   cwd?: string | undefined
   readonly?: boolean | undefined
@@ -212,7 +206,6 @@ export function deriveCaseViewModel(options?: {
   const mode = deriveSessionMode({
     session: opts.session,
     isViewed: opts.isViewed,
-    isResumed: opts.isResumed,
     workingDirectory: opts.workingDirectory,
     cwd: opts.cwd,
     projection: proj,
diff --git b/packages/bizsim-pack/src/client/contract/viewer-lock.ts a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
index 1143eb23..5b6eeee8 100644
--- b/packages/bizsim-pack/src/client/contract/viewer-lock.ts
+++ a/packages/bizsim-pack/src/client/contract/viewer-lock.ts
@@ -6,43 +6,6 @@ import { deriveSessionMode, sessionCapabilities } from './view-model.ts'
 import { blankWorkspaceMembers, currentTabViewer, setTabActiveViewer, trackTabMainView } from './viewer-tabs.ts'
 
 const viewSessions = new Map<string, boolean>()
-/** Sessions created by resumePendingCaseInChat: blank + run-bound, but editable. */
-const resumedSessions = new Set<string>()
-const RESUMED_STORAGE_KEY = 'bizsim.resumedSessions.v1'
-
-function readResumedStorage(): string[] {
-  try {
-    const storage = typeof globalThis !== 'undefined' && 'localStorage' in globalThis
-      ? (globalThis as { localStorage?: Storage | null }).localStorage
-      : null
-    if (!storage || typeof storage.getItem !== 'function') return []
-    const raw = storage.getItem(RESUMED_STORAGE_KEY)
-    if (!raw) return []
-    const parsed: unknown = JSON.parse(raw)
-    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
-  } catch (error) {
-    reportClientWarn('resumed session storage read failed', error)
-    return []
-  }
-}
-
-function writeResumedStorage(): void {
-  try {
-    const storage = typeof globalThis !== 'undefined' && 'localStorage' in globalThis
-      ? (globalThis as { localStorage?: Storage | null }).localStorage
-      : null
-    if (!storage || typeof storage.setItem !== 'function') return
-    if (resumedSessions.size === 0) {
-      if (typeof storage.removeItem === 'function') storage.removeItem(RESUMED_STORAGE_KEY)
-    } else {
-      storage.setItem(RESUMED_STORAGE_KEY, JSON.stringify([...resumedSessions]))
-    }
-  } catch (error) {
-    reportClientWarn('resumed session storage write failed', error)
-  }
-}
-
-for (const id of readResumedStorage()) resumedSessions.add(id)
 const composerBlockSyncers: (() => void)[] = []
 
 interface GuardedUiWorkspace {
@@ -63,18 +26,6 @@ export function isViewSession(sessionId?: string | null): boolean {
   return Boolean(sessionId && viewSessions.get(sessionId))
 }
 
-export function markResumedSession(sessionId: string | null | undefined, active: boolean): void {
-  if (!sessionId) return
-  if (active) resumedSessions.add(sessionId)
-  else resumedSessions.delete(sessionId)
-  writeResumedStorage()
-  notifyComposerBlockSyncers()
-}
-
-export function isResumedSession(sessionId?: string | null): boolean {
-  return Boolean(sessionId && resumedSessions.has(sessionId))
-}
-
 export function subscribeViewSessions(fn: () => void): () => void {
   composerBlockSyncers.push(fn)
   return () => {
@@ -95,8 +46,6 @@ export function notifyComposerBlockSyncers(): void {
 
 onStoreReset(() => {
   viewSessions.clear()
-  resumedSessions.clear()
-  writeResumedStorage()
   setTabActiveViewer('')
   notifyComposerBlockSyncers()
 })
@@ -319,7 +268,7 @@ export function installReadOnlyViewerComposerLock(ctx: Partial<ClientPluginConte
       for (const id of ids) {
         const summary = byId[id]
         if (!summary || summary.blank !== true || summary.archived) continue
-        const mode = deriveSessionMode({ session: summary, isViewed: Boolean(viewSessions.get(id)), isResumed: resumedSessions.has(id) })
+        const mode = deriveSessionMode({ session: summary, isViewed: Boolean(viewSessions.get(id)) })
         if (sessionCapabilities(mode).lockComposer) {
           shouldBlock[id] = true
         }
@@ -453,7 +402,6 @@ export function resumePendingCaseInChat(
             ))
           : Promise.resolve(sessionId))
           .then((sid) => {
-            markResumedSession(sid, true)
             openSession(sid)
             requestResumeDraft(ctx, sessions, sid, draft)
             return sid
diff --git b/packages/bizsim-pack/src/client/decision/brief.tsx a/packages/bizsim-pack/src/client/decision/brief.tsx
index 9fa79556..b41a513e 100644
--- b/packages/bizsim-pack/src/client/decision/brief.tsx
+++ a/packages/bizsim-pack/src/client/decision/brief.tsx
@@ -33,7 +33,6 @@ import type {
   Translator,
 } from '../contract/types.ts'
 import { deriveCaseViewModel, type CaseViewModel } from '../contract/view-model.ts'
-import { isResumedSession } from '../contract/viewer-lock.ts'
 import { EvidenceCoverageBar } from './charts.tsx'
 
 export { briefNotReady }
@@ -311,7 +310,6 @@ export function Brief(props: BriefProps): ReactElement {
   const vm = deriveCaseViewModel({
     view,
     session: sessionObj,
-    isResumed: isResumedSession(props.sessionId),
     cwd,
     missingWorkspace: !cwd && !props.sessionId,
     wsConnected,
@@ -319,8 +317,7 @@ export function Brief(props: BriefProps): ReactElement {
     inputActions: props.inputActions,
     onResumePendingCase: props.onResumePendingCase,
   })
-  const isHistoricalDossier = vm.capabilities.readonly || Boolean(props.readonly)
-    || (Boolean(sessionObj?.blank) && !isResumedSession(props.sessionId))
+  const isHistoricalDossier = vm.capabilities.readonly || Boolean(props.readonly) || Boolean(sessionObj?.blank)
   const studioView = useStudio(isHistoricalDossier ? key : null)
   const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null
   const readiness = p?.readiness?.state
diff --git b/packages/bizsim-pack/src/client/decision/decision-studio.tsx a/packages/bizsim-pack/src/client/decision/decision-studio.tsx
index e93c6950..6db510ab 100644
--- b/packages/bizsim-pack/src/client/decision/decision-studio.tsx
+++ a/packages/bizsim-pack/src/client/decision/decision-studio.tsx
@@ -22,7 +22,6 @@ import type {
   UserQuestionLiveState,
 } from '../contract/types.ts'
 import { deriveCaseViewModel } from '../contract/view-model.ts'
-import { isResumedSession } from '../contract/viewer-lock.ts'
 import { renderCaseStatusOrNotReady } from './brief-not-ready.tsx'
 import { renderFullDossier } from './dossier-sections.tsx'
 import { CashflowLab, STUDIO_LABS, WhatIfLab, resolveStudioLab } from './studio-labs.tsx'
@@ -88,7 +87,6 @@ export function DecisionView(props: {
   const vm = deriveCaseViewModel({
     view,
     session: props.session ?? sessionObj,
-    isResumed: isResumedSession(props.sessionId),
     cwd,
     missingWorkspace: !cwd && !props.sessionId,
     wsConnected,
```

## 修复关联

- fix change: `resume-session-mode-truth`
- `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/ambient/ambient.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `tests/contracts/cockpit-view-model.spec.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- 同类扫过：`deriveSessionMode` 的 3 个调用点（view-model 主视图、intake-actions、viewer-lock 锁）都传了 `isResumed`；`brief.tsx` 的 `isHistoricalDossier` 不再把 resumed 当历史；`viewer-tabs` 的 viewer 判定保留（未传 isResumed 的路径仍只读）。
