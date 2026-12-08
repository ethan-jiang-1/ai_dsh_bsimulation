---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-hitl-visibility-and-option-binding
family: hitl-option-binding
review: agent
reviewed: 2026-12-05
reviewer: subagent:349ed615-b476-42f6-9a1c-336367b4b3e3
review_note: backlog:prove-red BUG-589-decision-studio-missing-hitl-cue RED then GREEN
---

# BUG-589: 决策工作台/Decision 视图不呈现 pending HITL 的类型与『下一步』（Brief 有、Studio 没有）

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision view and brief surface present evidence, countercase, and HITL cues"）明确要求 **Decision view 与 brief 两个面都呈现 HITL cues**；`docs/architecture/cockpit.md`（Decision Studio）规定决策工作台呈现完整决策与下一步。
- **实际观察**（真实 Chromium，两个 pending HITL 的合法状态）：
  1. `case-c2-e2e`（`ask.hitl=review_route`）：Brief 显示 `路线选择` 与 `下一步: 待你决定：路线选择`；但 `决策工作台`（侧栏 Decision 视图）全文**没有 `路线选择`、没有 `下一步`**（`/路线选择/` 为 false），只有 ask 选项与 `推荐`。
  2. `case-h2`（`ask.hitl=candidate_disposition`）：Brief 显示 `采纳决定` 与 `下一步: 待你决定：采纳决定`；`决策工作台` 全文**没有 `采纳决定`**（`/采纳决定/` 为 false），同样没有 `下一步`。
  3. 源码侧：`surfaces/decision-studio.mjs` 的 `decisionDocument` 完全未读取 `p.ask.hitl`；只有 `surfaces/brief.mjs` 的 `briefDocument` 渲染 `hitl` 类型/高亮/下一步。也就是说，用户在「完整决策」入口阅读时，不知道有一个待决事项、也不知道它是什么阶段。
- **影响**：决策者可能只读完整的 Decision 视图就关闭页面，漏掉 Sidebar Brief 里的待办；尤其 H1/H2 是发布前的关键人工检查点。
- **证据**：`runtime/explore/evidence/BUG-589/evidence.json`、`r7-2-h1-studio.png`、`r6-2-h2-studio.png`。

## 根因

- `decisionDocument`（`surfaces/decision-studio.mjs`）把 Hero/关键点/反方/ask/证据拼起来，但 HITL 提示只存在于 `briefDocument`（`surfaces/brief.mjs`）；两个面共用同一个 `p.ask.hitl` 数据却没有共用渲染。
- Decision view（conversation.view）与侧栏 `决策工作台` 都走 `decisionDocument`，因此两处都缺失；Brief 与 Studio 在 HITL 呈现上分叉。
- 必须不受影响的相邻路径：Brief 的 `路线选择`/`采纳决定`/`下一步` 保留；`ask.hitl=blocked` 的 Brief 文案不变；Studio 的只读 ask 选项与「在对话里回答」提示保留；无 HITL 的 ready 案件不新增空块。
- 证伪观察：若 pending review_route/candidate_disposition 时 Studio 出现与 Brief 等价的类型与「下一步」提示，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

- **跨工作台对齐面**：现有 `cockpit-documents.spec.mjs` 只检查了 `Brief` 与 `DecisionView` 独立快照，未对两面呈现同一 `p.ask.hitl` 进行跨面等价断言（类型标签 + 下一步动作）。

## 修复编组

- 编组: cluster
- 共同契约: 决策卡（Brief 与 DecisionView）必须统一呈现同一 `ask.hitl` 类型标签、选项与下一步提示，不能仅在 Brief 显示而 Studio 缺失。
- 同组: `BUG-587` (primary), `BUG-575`, `BUG-579`, `BUG-588`, `BUG-590`
- 不并组: BUG-576/581/582/585 属于 Process/Cases 投影真值。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `the Decision view and the Brief render the same pending HITL cue`
- 保留 Brief 现有 HITL 文案与 Studio 只读 ask 提示。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="the Decision view and the Brief render the same pending HITL cue" tests/contracts/cockpit-documents.spec.mjs` -> `DecisionView must render the same pending HITL tag as Brief`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-589-decision-studio-missing-hitl-cue`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -257,18 +257,9 @@ export function decisionDocument(props) {
           ? againstItems.map(function (line, idx) { return React.createElement(Paragraph, { key: 'ag-' + idx }, line); })
           : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none')))),
     React.createElement('section', { className: 'bsim-card bsim-ask' },
-      p.ask && p.ask.hitl && p.ask.hitl.type
-        ? React.createElement('div', { className: 'bsim-hitl-cue' },
-          React.createElement(Tag, { tone: 'warn' }, p.ask.hitl.type === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type)),
-          p.ask.hitl.type !== 'blocked'
-            ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'brief.hitlFocus'))
-            : null)
-        : null,
       React.createElement('div', { className: 'bsim-ask-banner' },
         React.createElement('div', { style: { flex: '1 1 320px' } },
           React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
-          React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: tr(t, 'view.answerInComposer') }),
-          React.createElement('p', { className: 'bsim-next' },
-            React.createElement('strong', null, tr(t, 'brief.next') + ': '), nextStepLabel(t, p))),
+          React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: tr(t, 'view.answerInComposer') })),
         canChat ? React.createElement(DshButton, {
           type: 'button',
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-hitl-visibility-and-option-binding`
- Primary owners: `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs` (`decisionDocument`), `packages/bizsim-pack/src/client/helpers.mjs` (`nextStepLabel`), `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-documents.spec.mjs` (`the Decision view and the Brief render the same pending HITL cue`)
