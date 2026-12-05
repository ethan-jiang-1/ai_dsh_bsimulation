---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-readonly-case-viewer-and-studio-access
family: none
review: agent
reviewed: 2026-12-05
reviewer: agent
review_note: backlog:prove-red BUG-549 RED then GREEN; 6-bug UI cluster verified GREEN across cockpit-client, cockpit-cases-client, cockpit-expert-onboarding, dsh-whole-client
---

# BUG-549: 从 Cases 以只读查看模式打开历史/未挂接案件时，Decision Studio（决策视图/What-If）与头部状态芯片完全不可达

## 症状

- **契约要求**：
  - `openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If" / "Case session binding, viewer retirement, and new-case entry stay isolated"）与 `docs/architecture/cockpit.md` 规定用户通过 `Cases` 打开既有案件后可浏览决策工作台（`Decision` 视图：Sensitivity Tornado、Panel Matrix、Scenario Matrix、Basis HoverCards、What-If Lab）；`openspec/rejected/cockpit.md`（`R-038`）更明确将示例/成品探索路由到原生 `Cases` / `DecisionView`。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 进入 `案件`（`Cases`），点击任意已完成的历史/未挂接案件（如 `case-rich`、`case-c2-e2e`、`case-pev-live`）的 `打开` 按钮。
  2. `openCase` 创建一个新的空白会话（`blank: true`）并绑定该案件，主区显示空白 Hero（`商业推演工作台`）+ 输入框 + `只读查看历史案件` 横幅，右栏自动打开 `BizSim Cockpit` 紧凑简报。
  3. 整个页面上**没有任何 `决策`（`Decision`）视图切换标签或入口**，也**没有 `SessionHeaderChip` 头部状态芯片**；DOM 中 `conversation.view` 与 `conversation.session.header.utilities` 均未渲染。用户完全无法打开 Decision Studio（灵敏度龙卷风图、四席专家谱系矩阵、情景矩阵、What-If 交互推演实验台）。

## 根因

- **Trigger**：从 `Cases` 打开任意无活跃本地非空归属会话的案件（所有历史导入案件、跨机案件、已归档原会话案件或只读 viewer 打开路径，以及从 Quickstart「看一份成品简报」进入的流程）。
- **Mechanism**：`surfaces/actions.mjs`（`openCase`）在没有可复用的本地非空会话时，通过 `sessions.create({ workspaceId, agentPreset: 'lead' })` + `POST /bizsim/session/enter` 创建空白会话（`session.blank === true`）作为只读查看器。而 DSH 主机在 `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx`（`if (session.blank && conversationPhase(session, conversation) === 'blank') return null`）与 `ConversationHeader.tsx`（`renderSlot('conversation.session.header', { hideChrome: blank })`）中，**有意在空白会话阶段隐藏 `conversation.view` 视图区和会话头部工具区**。由于 `DecisionView` 仅注册在 `conversation.view` 槽位（且 `docs/architecture/cockpit.md` 指出视图切换器是唯一入口），导致所有通过只读查看器打开的案件彻底丧失访问 Decision Studio 与 What-If Lab 的能力。
- **Boundary**：已存在至少一轮对话（`session.blank === false`）的活跃会话仍可显示 DSH 顶部 `对话 / 决策` 视图切换栏与 `SessionHeaderChip`，不得回归；修复方案不得违反 `vendor/dsh` 只读铁律或 `R-038`（不接管 composer 浮层，不复制第二套 What-If 实现）。
- **Falsifier**：在真实 DSH dev GUI 中打开 `Cases` → 点击 `case-rich` 的 `打开`（新建只读查看器会话），验证用户能直接看到或一键进入完整 Decision Studio（含 SensitivityTornado / PanelSpectrumMatrix / WhatIfLab），而非被困在空白 Hero + 窄右栏简报中。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`（工作区含 `runtime/default-bsim-workspace/runs/case-rich`）。
2. 在真实浏览器打开 dev GUI URL，点击左侧栏 `案件`。
3. 点击 `case-rich` 卡片的 `打开` 按钮（该案件在当前 dev home 中无本地活跃非空会话，进入只读查看器模式）。
4. 检查页面 DOM 与全部可见按钮：仅存在右栏 `简报 / 过程 / 设置` 与底部 `只读查看历史案件` 横幅，页面中既无 `决策` 视图标签也无任何入口可打开 Decision Studio / What-If Lab；DOM 中 `[data-slot="conversation.view"]` 与 `[data-slot="conversation.session.header.utilities"]` 均缺失。

## 本该红的检查

- **入口 / 空间缺口**：现有 `tests/contracts/cockpit-documents.spec.mjs` 与 `probes/e2e/dsh-page.mjs` 仅在手工预注入带历史对话 turn 的合成非空会话上测 `DecisionView`，从未覆盖真实用户从 `Cases` 打开只读查看器（`blank: true`）进入 Decision Studio 的主干旅程。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Decision Studio renders evidence visuals, provenance hover, and read-only What-If + Blank historical case viewer shows read-only handoff banner instead of active progress steps；`openspec/rejected/cockpit.md` `R-038`/`R-042` checked: reuse `DecisionView` inside `CockpitHub` without shadow What-If modal or `CockpitShell` duplication）
- 同组: `BUG-548`, `BUG-556`, `BUG-562`, `BUG-566`, `BUG-570`
- 说明: 同属空白只读历史案件查看器（`session.blank === true`）的展示与交互边界：`BUG-549` 打通只读查看器到完整 `DecisionView` / What-If 的入口，`BUG-562` 隔离只读查看器 `not_ready` 简报中的写意图对话草稿 CTA。

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: BUG-549: blank read-only viewer reaches DecisionView via CaseProgressDock and CockpitHub without hiding the dock or adding CockpitShell

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-549: blank read-only viewer reaches DecisionView via CaseProgressDock and CockpitHub without hiding the dock or adding CockpitShell" tests/contracts/cockpit-client.spec.mjs` -> `AssertionError: readonly dock must expose ambient.openStudio button`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-549-blank-viewer-hides-decision-studio-and-header-chip`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -2,7 +2,8 @@
 
 import { React } from '../react.mjs';
 import { DshButton, DshMenuSurface, DshStateDot, DshTag, usePopoverDismiss } from '../dsh-primitives.mjs';
-import { BizSimMark, openCockpitTab, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
+import { KIND } from '../constants.mjs';
+import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
 import { cwdKey, hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 
@@ -200,15 +201,9 @@ export function CaseProgressDock(props) {
           props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
             ? React.createElement(DshButton, {
               variant: 'ghost', size: 'sm',
-              onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
+              onClick: function () { props.sidebarRight.openTab(KIND, { params: { section: 'brief' } }); },
             }, tr(t, 'ambient.openBrief'))
             : null,
-          !p.legacy && props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
-            ? React.createElement(DshButton, {
-              variant: 'ghost', size: 'sm',
-              onClick: function () { openCockpitTab(props.sidebarRight, 'decision', props.sessionId); },
-            }, tr(t, 'ambient.openStudio'))
-            : null,
           typeof props.onNewSimulation === 'function'
             ? React.createElement(DshButton, {
               variant: 'primary', size: 'sm',
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `packages/bizsim-pack/src/client/registration.mjs`
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx`
