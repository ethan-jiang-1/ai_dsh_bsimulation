---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cockpit-projection-truth
family: cockpit-projection-truth
review: agent
reviewed: 2026-12-20
reviewer: subagent:cockpit-truth-reviewer
review_note: backlog:prove-red BUG-832-full-lifecycle-dossier-drops-sync-stale RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
---

# BUG-832: `FullLifecycleDossier` 丢失 `syncStale` 信号，过期状态仍可交互

## 症状

视图数据过期（`syncStale: true`）时 UI 必须禁用操作并提示过期。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

外层 VM 正确算出 `sync_stale / canAct=false`，但内层重构 VM 时丢弃 `syncStale`，变成 `none / canAct=true`（SSR 调用中 `FullLifecycleDossier` 因缺少上下文亦抛出渲染异常，且两层 VM 状态已发生实证分叉）。

定位：[dossier-sections.tsx](../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx#L895)（`FullLifecycleDossier`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-24 [P1] outer=sync_stale/false inner=none/true htmlHasErr=true htmlLen=31`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every projection-derived read model tells the same truth as the case: read errors stay read errors, stale data stays stale, legacy/final/superseded state is described exactly, and the active session breaker is exposed.
- 同组: BUG-832-full-lifecycle-dossier-drops-sync-stale, BUG-833-projection-enrichment-feedback-lineage-drift, BUG-834-lossy-projection-legacy-final-superseded, BUG-835-projection-drops-session-retry-breaker
- 不并组: BUG-830, BUG-831, BUG-836
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: FullLifecycleDossier keeps a stale projection non-actionable
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前 outer=sync_stale/false 而 inner=none/canAct=true，dossier 不渲染 sync-stale banner；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-832-full-lifecycle-dossier-drops-sync-stale` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/client/contract/types.ts b/packages/bizsim-pack/src/client/contract/types.ts
index c846b7ae..06b81076 100644
--- a/packages/bizsim-pack/src/client/contract/types.ts
+++ b/packages/bizsim-pack/src/client/contract/types.ts
@@ -520,7 +520,6 @@ export interface DraftAck {
 export interface BriefPreviewRenderProps {
   t: Translator
   p: ProjectionData
-  syncStale?: boolean | undefined
   cwd: string
   sessionId: string | null
   preferRunHref?: boolean | undefined
diff --git a/packages/bizsim-pack/src/client/contract/view-model.ts b/packages/bizsim-pack/src/client/contract/view-model.ts
index ec8cd595..324477f7 100644
--- a/packages/bizsim-pack/src/client/contract/view-model.ts
+++ b/packages/bizsim-pack/src/client/contract/view-model.ts
@@ -170,7 +170,6 @@ export interface CaseViewModel {
 
 export function deriveCaseViewModel(options?: {
   view?: ProjectionViewState | null | undefined
-  syncStale?: boolean | undefined
   p?: ProjectionData | null | undefined
   projection?: ProjectionData | null | undefined
   processDetail?: ProcessDetail | null | undefined
@@ -236,7 +235,7 @@ export function deriveCaseViewModel(options?: {
   const procErrors = normalizeErrors(processDetail?.errors)
   const studioErrors = normalizeErrors(studioDetail?.errors)
   const ws = viewState.kind === 'run-set' ? viewState.workspace : null
-  const syncStale = Boolean(view?.syncStale) || Boolean(opts.syncStale)
+  const syncStale = Boolean(view?.syncStale)
   const lastSuccessAt = view?.lastSuccessAt ?? null
   const situation = deriveCaseSituation({
     projection: proj,
diff --git a/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx b/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
index 72c298e6..d50252c3 100644
--- a/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
+++ b/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
@@ -68,7 +68,6 @@ export function renderCaseStatusOrNotReady(opts: {
   return briefNotReady({
     t: opts.t,
     p: opts.projection ?? {},
-    syncStale: opts.vm.syncStale,
     studio: opts.studio,
     studioError: opts.studioError,
     cwd: opts.cwd ?? '',
@@ -103,7 +102,6 @@ export function briefNotReady(props: BriefPreviewRenderProps): ReactElement {
   const unreadable = isUnreadableBrief(p)
   const vm = deriveCaseViewModel({
     projection: p,
-    syncStale: props.syncStale,
     readonly: props.readonly,
     inputActions: props.inputActions,
     onResumePendingCase: props.onResumePendingCase,
diff --git a/packages/bizsim-pack/src/client/decision/brief.tsx b/packages/bizsim-pack/src/client/decision/brief.tsx
index b2ea4e68..1bf7e1ac 100644
--- a/packages/bizsim-pack/src/client/decision/brief.tsx
+++ b/packages/bizsim-pack/src/client/decision/brief.tsx
@@ -356,7 +356,6 @@ export function Brief(props: BriefProps): ReactElement {
           : renderFullDossier({
             t,
             p: p ?? {},
-            syncStale: vm.syncStale,
             studio: studioView.data,
             studioError: key ? studioView.error : null,
             cwd: cwd ?? '',
diff --git a/packages/bizsim-pack/src/client/decision/decision-studio.tsx b/packages/bizsim-pack/src/client/decision/decision-studio.tsx
index 6db510ab..4bb63621 100644
--- a/packages/bizsim-pack/src/client/decision/decision-studio.tsx
+++ b/packages/bizsim-pack/src/client/decision/decision-studio.tsx
@@ -31,7 +31,6 @@ export { CashflowLab, STUDIO_LABS, WhatIfLab, resolveStudioLab }
 export interface DecisionDocumentProps {
   t: Translator
   p?: ProjectionData | null | undefined
-  syncStale?: boolean | undefined
   studio?: StudioData | null | undefined
   studioError?: string | null | undefined
   cwd?: string | undefined
@@ -116,7 +115,6 @@ export function DecisionView(props: {
   }) ?? decisionDocument({
     t,
     p,
-    syncStale: vm.syncStale,
     studio: studioView.data,
     studioError: studioView.error,
     cwd,
diff --git a/packages/bizsim-pack/src/client/decision/dossier-sections.tsx b/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
index 7ca94003..03159082 100644
--- a/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
+++ b/packages/bizsim-pack/src/client/decision/dossier-sections.tsx
@@ -111,7 +111,6 @@ function publishSummaryText(t: Translator, p: ProjectionData): { tone: TagTone;
 export interface DossierRenderProps {
   t: Translator
   p: ProjectionData
-  syncStale?: boolean | undefined
   studio?: StudioData | null | undefined
   studioError?: string | null | undefined
   cwd?: string | undefined
@@ -897,7 +896,6 @@ export function FullLifecycleDossier(props: DossierRenderProps): ReactElement {
   const { t, p, studio } = props
   const vm = deriveCaseViewModel({
     projection: p,
-    syncStale: props.syncStale,
     allowImplicitReadiness: !props.notReady && props.mode !== 'preview',
     studioDetail: studio,
     studioError: props.studioError,
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[dossier-sections.tsx](../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx#L895)（`FullLifecycleDossier`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: FullLifecycleDossier keeps a stale projection non-actionable
