---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-preview-by-run-path
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale) -> GREEN
---

# BUG-284: Cases 右画布预览按 sessionId 查询导致挂接会话失效后简报空白

## 症状

在 `Cases` 左栏列表点击一个标记为 `会话已挂接`（`Session linked`）的案件预览时，当该案件 `state.json` 记录的 `session_id` 在当前 `$DSH_HOME` 不存在（例如工作区被迁移/共享、或旧 DSH 会话已清理），右侧只读预览画布（`CaseDetailPane`）无法渲染决策简报，仅显示一行问题文本（例如 `Should the plan hold?`），无任何结论标签、关键点、状态点或文档链接；若原会话随后通过 `session/enter` 改绑到另一个案件，甚至会张冠李戴地预览成另一案件的内容。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `CaseDetailPane` 使用 `cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path)` 构造 `useProjection(key)` 的键。根据 `store.mjs` `projectionUrl(key)`，只要 `sessionId` 非空，`cwdKey` 就返回 `session:<sessionId>` 而丢弃 `selected.row.path`，向服务端发起 `/bizsim/projection?session=<sessionId>`；当该 `sessionId` 未注册在当前宿主 `sessions` 存储中或已被改绑到其它 `run` 时，服务端找不到对应 `run` 或返回其它案件数据，`CaseDetailPane` 则回落到 `!p ? StateBox(question)` 空白兜底。
- **Adjacent boundaries**: 正在进行中的**会话**（顶栏胶囊、进度条、右栏 `BizSim`、全屏「决策」）必须继续按 `session:<sessionId>` 追踪会话当前挂接的案件；而 `Cases` 页面本身代表文件系统工作区上的明确 `selected.row.path` 案件目录，预览始终应按该目录自身路径读取，不该经过历史 `sessionId` 间接解析。
- **Falsifiable observation**: 让一个 `state.json` 含未知/过期 `session_id`（或指向另一案件的 `session_id`）的真实案件点击预览时，若 `CaseDetailPane` 按 `selected.row.path` 请求 `/bizsim/projection?run=...` 并完整显示该案的简报，则本根因成立。

## 复现

1. 在任一可用案件 `state.json` 中写入一个当前 `$DSH_HOME/sessions` 中不存在的 `session_id`（或把其他 `$DSH_HOME` 的工作区导入当前 DSH 并点击「案件」列表中的 `case-rich` / `case-blocked`）。
2. 在左侧栏选中该案件，观察右侧 `CaseDetailPane`。
3. 实际结果：仅见标题按钮与一句 `Should the plan hold?` 空状态框（实机截图：`runtime/e2e/audit/wave3d/01-en-cases-light.png`、`runtime/e2e/audit/wave3d/02-en-cases-blocked.png`）。

## 本该红的检查

- `tests/contracts/cockpit-cases-client.spec.mjs` 中对 `Cases` 预览的夹具未覆盖「`row.sessionId` 非空但不可在当前宿主解析为该 `run.path`」的场景。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 仅 `CaseDetailPane` 对明确已知 `selected.row.path` 误用了 `cwdKey(sessionId, ...)`；其余会话槽位仍按会话投影工作。

## 修好判据

- `CaseDetailPane` 预览已知 `selected.row.path` 时始终以规范 `run` 路径加载投影，不再受失效、迁移或改绑的 `session_id` 干扰；`view.error` 时给出可读错误态而非静默吞成单行问题文本。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale`

## 红绿证据

- 先红: `node --test --test-name-pattern "CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale" tests/contracts/cockpit-cases-client.spec.mjs` 失败：`AssertionError [ERR_ASSERTION]: detail preview loads brief by run path even if recorded sessionId is stale`
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs`（61/61 pass）
- 变异: `pnpm backlog:prove-red BUG-284-cases-preview-breaks-on-stale-session-id` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 9e0e2e9f..43b826d4 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -2751,7 +2751,7 @@ function CaseCard(props) {
 function CaseDetailPane(props) {
   var t = props.t;
   var selected = props.selected;
-  var key = selected ? selected.row.path : null;
+  var key = selected ? cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path) : null;
   var view = useProjection(key);
   if (!selected) {
     return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': tr(t, 'brief.title') },
@@ -2760,13 +2760,11 @@ function CaseDetailPane(props) {
   var p = view.data;
   var body = view.loading && !p
     ? React.createElement(Skeleton, null)
-    : view.error && !p
-      ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.unreadable'))
-      : !p
-        ? React.createElement(StateBox, null, caseQuestion(t, selected.row.question))
-        : p.readiness && p.readiness.state === 'not_ready'
-          ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument })
-          : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument });
+    : !p
+      ? React.createElement(StateBox, null, caseQuestion(t, selected.row.question))
+      : p.readiness && p.readiness.state === 'not_ready'
+        ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: selected.row.sessionId, openDocument: props.openDocument })
+        : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: selected.row.sessionId, openDocument: props.openDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
       React.createElement('div', null,
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 154d6e17..9908ae79 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -5,7 +5,7 @@ import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } fr
 import { caseQuestion, caseReadiness, groupCases, joinCases } from '../cases.mjs';
 import { BizSimMark, localeOf, relativeTime } from '../helpers.mjs';
 import { Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
-import { normalizePath, useCases, useProjection } from '../store.mjs';
+import { cwdKey, normalizePath, useCases, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 import { briefDocument, briefNotReady } from './brief.mjs';
 
@@ -69,7 +69,7 @@ export function CaseCard(props) {
 function CaseDetailPane(props) {
   var t = props.t;
   var selected = props.selected;
-  var key = selected ? selected.row.path : null;
+  var key = selected ? cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path) : null;
   var view = useProjection(key);
   if (!selected) {
     return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': tr(t, 'brief.title') },
@@ -78,13 +78,11 @@ function CaseDetailPane(props) {
   var p = view.data;
   var body = view.loading && !p
     ? React.createElement(Skeleton, null)
-    : view.error && !p
-      ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.unreadable'))
-      : !p
-        ? React.createElement(StateBox, null, caseQuestion(t, selected.row.question))
-        : p.readiness && p.readiness.state === 'not_ready'
-          ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument })
-          : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument });
+    : !p
+      ? React.createElement(StateBox, null, caseQuestion(t, selected.row.question))
+      : p.readiness && p.readiness.state === 'not_ready'
+        ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: selected.row.sessionId, openDocument: props.openDocument })
+        : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: selected.row.sessionId, openDocument: props.openDocument });
   return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
     React.createElement('div', { className: 'bsim-cases-detail-head' },
       React.createElement('div', null,
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-cases-client.spec.mjs`、`checks/test/suite-census.json`
