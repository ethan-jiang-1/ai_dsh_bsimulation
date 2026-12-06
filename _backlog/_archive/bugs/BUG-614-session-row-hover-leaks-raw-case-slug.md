---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-cases-sidebar-and-hero-truthfulness
family: cockpit-022-cases-sidebar-and-hero-truthfulness
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-614-session-row-hover-leaks-raw-case-slug RED then GREEN; whole-client vitest + cockpit specs PASS
---

# BUG-614: SessionRowHover leaks raw case directory slug instead of commercial case question

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中，将鼠标悬停在左侧边栏绑定案件的会话行上时，DSH 弹出的会话悬停卡片中 `SessionRowHover` 直接展示原始内部目录 slug：`BizSim: case-whatif`（后接状态标签），而不是商业问题标题（如 `Should the plan hold?`）。违反 `openspec/specs/cockpit/ui/spec.md` 及 UX v8（`BUG-602`）用户可见文本零原始 `case-*` slug 契约。

## 根因

`packages/bizsim-pack/src/client/surfaces/ambient.mjs` 中的 `SessionRowHover` 直接拼接 `tr(t, 'tab.title') + ': ' + text(cached.data.run.id, '')`，未复用同文件已有的 `caseHeadline(t, cached.data, tr(t, 'tab.title'))`（该函数通过 `caseQuestion(t, p.run.question)` 渲染商业问题，缺省时显示「立项待确认」/ `"Framing pending"`，而将原始 `run.id` 仅放在 `title` 提示上）。

- Boundary：`SessionRowHover` 仍须保留状态标签（`callSummaryTag`）、在 `title` 属性保留 `run.id` 供调试定位、长标题单行省略不撑破 DSH 悬停卡，且未绑定案件的会话继续返回 `null`。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 启动含已绑定非空白会话（如 `case-whatif`）的 DSH `0.2.2` Web GUI，将鼠标悬停在左侧边栏该会话行上；
2. 观察悬停卡片中显示 `BizSim: case-whatif`；
3. 或运行永久回归 `tests/contracts/dsh-whole-client.vitest.ts` :: `SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip`。

## 本该红的检查

`tests/contracts/cockpit-surface.spec.mjs` 仅断言 `SessionRowHover` 渲染了 `.bsim-row-hover` class，未断言其主文案不含原始 `case-*` slug（断言缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 侧边栏悬停卡片、Cases Hub 筛选/键盘交互与 Hero 快捷设置在所有边界态必须如实反映当前业务语义且不泄露内部状态
- 同组: BUG-614, BUG-615, BUG-617
- 不并组: BUG-611/BUG-612/BUG-613/BUG-616（属于只读复盘视图与断点续接契约家族）

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip`
- Boundary：有 `question` 的案件渲染 `question`、未框定案件渲染本地化「立项待确认」/ `"Framing pending"`，主文本不含 `case-*`，`title` 保留 `run.id`，状态标签不变。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "SessionRowHover renders commercial"` -> FAIL (`AssertionError: expected 'BizSim: case-whatif完整' to contain 'Should the plan hold?'`)
- 后绿: `node checks/test/run-whole-client.mjs -t "SessionRowHover renders commercial"` -> PASS (1/1); `node --test tests/contracts/cockpit-*.spec.mjs` -> PASS (267/267)
- 变异: `pnpm backlog:prove-red BUG-614-session-row-hover-leaks-raw-case-slug`

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/ambient.mjs b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -271,12 +271,7 @@ export function SessionRowHover(props) {
   var cached = usePassiveProjection(props.sessionId);
   if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
   var summary = callSummaryTag(t, cached.data);
-  var runId = text(cached.data.run.id, '');
   return React.createElement('div', { className: 'bsim-row-hover' },
-    React.createElement('span', {
-      className: 'bsim-note bsim-row-hover-title',
-      title: runId || undefined,
-      style: { margin: 0 },
-    }, caseHeadline(t, cached.data, tr(t, 'tab.title'))),
+    React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tab.title') + ': ' + text(cached.data.run.id, '')),
     React.createElement(DshTag, { tone: summary.tone }, summary.label));
 }
```

## 修复关联

- change: `cockpit-ui-022-cases-sidebar-and-hero-truthfulness`
- files: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
