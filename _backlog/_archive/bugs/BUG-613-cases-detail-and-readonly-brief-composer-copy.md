---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-readonly-viewer-and-resume-hardening
family: cockpit-022-readonly-viewer-and-resume-hardening
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-613-cases-detail-and-readonly-brief-composer-copy RED then GREEN; archived with cockpit-ui-022-readonly-viewer-and-resume-hardening
---

# BUG-613: CaseDetailPane and readonly Brief show contradictory chat-composer instructions

## 症状

在真实 Chrome 探索测试（DSH `0.2.2-rc.5`）中观察到两处直接矛盾的交互指引：
1. 在 Cases Hub 点击任意待决 HITL 案件打开右侧预览窗格（`CaseDetailPane`）时，预览底部同时渲染「在对话里回答；这里只读」（`brief.answer`）与不可点击的静态文案「请回到左侧对话区拍板 →」（`brief.answerInChat`），但此时左侧是案件列表而非聊天对话区；
2. 在只读复盘会话（`readonly: true`）或已记录决策（`ask.recorded`）的右侧 `Brief` 标签页中，`briefDocument` 依然渲染「在对话里回答；这里只读」/ `"Answer in the composer; this surface is read-only"`，与旁边被锁定的只读复盘输入框直接矛盾。

违反 `openspec/specs/cockpit/ui/spec.md` 只读复盘与案件预览一致性要求。

## 根因

`packages/bizsim-pack/src/client/surfaces/cases.mjs` 中的 `CaseDetailPane` 调用 `briefNotReady` 与 `briefDocument` 时遗漏传入 `readonly: true`，导致 `briefDocument` 走入 `hitlType && !props.readonly` 分支渲染静态「请回到左侧对话区拍板 →」；同时 `packages/bizsim-pack/src/client/surfaces/brief.mjs` 中的 `briefDocument` 向 `AskOptions` 无条件传入 `footnote: tr(t, 'brief.answer')`，未像 `briefNotReady` 一样按 `props.readonly || ask.recorded` 屏蔽。

- Boundary：正常活跃会话（`readonly: false`）下未记录决策的 `Brief` 必须继续显示「在对话里回答；这里只读」与待决 HITL 时的「请回到左侧对话区拍板 →」；`CaseDetailPane` 的「打开」/「收起预览」与证据文档链接不受影响。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 启动 dev GUI，进入「案件」面板，点击含待决 HITL 的已就绪案件（如 `Should the plan hold?`）打开右侧预览窗格，观察底部的「在对话里回答；这里只读」与「请回到左侧对话区拍板 →」；
2. 点击「打开」进入只读复盘视图，观察右侧 `Brief` 仍渲染「在对话里回答；这里只读」；
3. 或运行永久回归 `tests/contracts/dsh-whole-client.vitest.ts` :: `CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact`。

## 本该红的检查

现有测试仅在 `briefNotReady` 断言了 `props.readonly` 屏蔽 `footnote`，未覆盖 `briefDocument` 与 `CaseDetailPane`（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 只读复盘视图、预览窗格与断点续接流在双语切换及能力边界上必须与真实只读状态严格一致（不残留旧语言锁定文案、不暴露无法发送的聊天入口或原始协议枚举）
- 同组: BUG-611

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact`
- Boundary：活跃非只读会话中未决策的 `Brief` 仍保留 `brief.answer` 与 `brief.answerInChat`；只读复盘、已记录决策及 Cases 预览中两者均被屏蔽。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "CaseDetailPane and readonly Brief"` -> `AssertionError: expected 'Should we expand in Q4?...' not to contain '在对话里回答；这里只读'`
- 后绿: 同一命令 -> pass（`CaseDetailPane` 与 `readonly: true` `briefDocument` 均隐藏 `brief.answer` 与死文案 `brief.answerInChat`；活跃可写 `briefDocument` 保持原指引）
- 变异: `pnpm backlog:prove-red BUG-613-cases-detail-and-readonly-brief-composer-copy`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -41,8 +41,8 @@ function CaseDetailPane(props) {
               React.createElement('div', null, tr(t, 'brief.legacy')),
               React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: openDetailDocument, label: tr(t, 'brief.final') }))
             : p.readiness && p.readiness.state === 'not_ready'
-              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument })
-              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument });
+              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument })
+              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
       React.createElement('div', { style: { minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' } },
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -364,7 +364,7 @@ function objectRows(value) {
             React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'brief.hitlFocus'))) : null,
           React.createElement('div', { className: 'bsim-ask' },
             React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
-            React.createElement(AskOptions, { t: t, ask: ask, footnote: props.readonly || ask.recorded ? null : tr(t, 'brief.answer') }),
+            React.createElement(AskOptions, { t: t, ask: ask, footnote: tr(t, 'brief.answer') }),
             vm.canResumeInChat
               ? React.createElement('div', { className: 'bsim-notready-actions' },
                 React.createElement(DshButton, {
```

## 修复关联

- change: `cockpit-ui-022-readonly-viewer-and-resume-hardening`
- files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
