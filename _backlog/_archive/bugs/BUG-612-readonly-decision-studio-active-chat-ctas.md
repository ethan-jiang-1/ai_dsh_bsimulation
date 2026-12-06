---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-readonly-viewer-and-resume-hardening
family: cockpit-022-readonly-viewer-and-resume-hardening
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-612-readonly-decision-studio-active-chat-ctas RED then GREEN; archived with cockpit-ui-022-readonly-viewer-and-resume-hardening
---

# BUG-612: DecisionView exposes active composer CTAs and answer-in-composer copy on readonly viewers

## 症状

当 `DecisionView` / `decisionDocument` 在只读复盘视图（`readonly: true`）下渲染已就绪案件时：
1. `WhatIfLab` 依然渲染主按钮「带参数回对话追问」（`studio.whatIfAsk`），点击后会往已锁定的只读输入框写入草稿并切回无法发送的只读会话；
2. 顶栏与「你的决定」区依然渲染两个主按钮「回到对话拍板 →」（`studio.backToChat`），在存在待决 HITL 时与「在新建对话中继续回答」（`viewer.resumePendingInChat`）并排冲突；
3. `AskOptions` 依然渲染底部指引「在下方对话框中回复即可拍板」（`view.answerInComposer`），与只读锁定状态直接矛盾。

违反 `openspec/specs/cockpit/ui/spec.md` 只读复盘视图与 `view-model.mjs` 能力矩阵（`readonly_viewer` / `readonly_resumable_hitl` 下 `canDraft: false`）。

## 根因

`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs` 在 `DecisionView` 的 `not_ready` 分支屏蔽了 `inputActions: isBlankViewer ? null : props.inputActions`，但在 `decisionDocument` 分支漏传了该屏蔽（直接透传未屏蔽的 `props.inputActions`）；同时 `decisionDocument` 内部 `canChat` 仅判断 `typeof props.openView === 'function'` 而未校验 `!props.readonly`，`AskOptions` 的 `footnote` 也未判断 `props.readonly || ask.recorded`。

- Boundary：正常可写的活跃会话（`readonly: false`）下，`DecisionView` 必须保留「带参数回对话追问」、「回到对话拍板 →」以及未记录决策时的「在下方对话框中回复即可拍板」提示；只读复盘且有待决 HITL 时仍须保留「在新建对话中继续回答」主按钮。
- Checked rejected：`R-001`、`R-042`。

## 复现

在 `tests/contracts/dsh-whole-client.vitest.ts` 中以 `readonly: true` / 空白只读复盘会话渲染 `DecisionView`（含 What-If 驱动因子与待决 HITL），观察页面同时出现「带参数回对话追问」、「回到对话拍板 →」与「在下方对话框中回复即可拍板」。

## 本该红的检查

`tests/contracts/cockpit-studio.spec.mjs` 与 `dsh-whole-client.vitest.ts` 仅验证了 `briefNotReady` 在只读态隐藏 `inputActions` 与 `footnote`，未覆盖 `DecisionView` / `decisionDocument` 在 `readonly: true` 态的 CTA 与脚注屏蔽（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 只读复盘视图、预览窗格与断点续接流在双语切换及能力边界上必须与真实只读状态严格一致（不残留旧语言锁定文案、不暴露无法发送的聊天入口或原始协议枚举）
- 同组: BUG-611

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `DecisionView masks composer draft CTAs and answer-in-composer copy on readonly viewers while preserving resume CTA`
- Boundary：活跃非只读会话（`readonly: false`）仍显示「带参数回对话追问」、「回到对话拍板 →」与未记录决策的脚注；已记录决策或只读视图不显示误导性输入框指引。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "DecisionView masks composer"` -> `AssertionError: expected '决策台 · Should we pilot in DACH?...' not to contain '带参数回对话追问'`
- 后绿: 同一命令 -> pass（只读视图隐藏 `带参数回对话追问` / `回到对话拍板 →` / `在对话里回答；这里不回答问题` 并保留 `在新建对话中继续回答`；可写活跃会话保留全部聊天 CTA 与脚注）
- 变异: `pnpm backlog:prove-red BUG-612-readonly-decision-studio-active-chat-ctas`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -169,7 +169,7 @@ export function decisionDocument(props) {
     return tr(t, 'brief.againstRedTeam') + ': ' + text(item.failure_mode, '') + ' — ' + tr(t, 'view.kill', 'kill') + ': ' + text(item.kill_criterion, '');
   });
   var againstItems = dissentItems.concat(redTeamItems);
-  var canChat = !props.readonly && typeof props.openView === 'function';
+  var canChat = typeof props.openView === 'function';
   var resumeHitl = vm.pendingHitl
     ? { type: vm.pendingHitl.type, question: vm.pendingHitl.question || (ask && ask.question) || '' }
     : null;
@@ -281,7 +281,7 @@ export function decisionDocument(props) {
       React.createElement('div', { className: 'bsim-ask-banner' },
         React.createElement('div', { style: { flex: '1 1 320px' } },
           React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
-          React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: props.readonly || ask.recorded ? null : tr(t, 'view.answerInComposer') }),
+          React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: tr(t, 'view.answerInComposer') }),
           React.createElement('p', { className: 'bsim-next' },
             React.createElement('strong', null, tr(t, 'brief.next') + ': '), nextStepLabel(t, p))),
         canChat ? React.createElement(DshButton, {
@@ -359,7 +359,7 @@ export function DecisionView(props) {
     body = decisionDocument({
       t: t, p: p, studio: studioView.data, studioError: studioView.error, cwd: cwd, sessionId: props.sessionId,
       locale: localeOf(props), openDocument: props.openDocument, openResource: props.openResource,
-      inputActions: isBlankViewer ? null : props.inputActions, openView: props.openView, readonly: isBlankViewer, onResumePendingCase: props.onResumePendingCase,
+      inputActions: props.inputActions, openView: props.openView, readonly: isBlankViewer, onResumePendingCase: props.onResumePendingCase,
     });
   }
   return React.createElement('div', { className: 'bsim-view bsim-view--wide' }, body);
```

## 修复关联

- change: `cockpit-ui-022-readonly-viewer-and-resume-hardening`
- files: `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
