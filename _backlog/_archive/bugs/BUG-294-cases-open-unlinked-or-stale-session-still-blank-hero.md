---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-open-viewer-workspace-and-auto-open-timing
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session) -> GREEN
---

# BUG-294: 从 Cases 打开未挂接或失效 session_id 案件仍落入空白 Hero 且耗尽右栏自动展开

## 症状

`cecdb431`（`BUG-281` 修复）只覆盖了「案件 `state.json` 记录的 `session_id` 恰好在当前 `$DSH_HOME` 中存在且非空白」的情况。当从 `Cases` 对以下两类常见案件点击「打开」时，原有 Bug 仍完整复现：

1. **未挂接案件**（`state.session_id === null`，如历史跑出的草稿/待确认案件）；
2. **挂接会话不在当前 home 的案件**（迁移项目目录、切换 `$DSH_HOME` 或旧会话被删除，导致 `state.session_id` 在本机找不到）。

表现：中栏停在「未分组 / 新会话」且工作区栏显示「选择工作区」（输入框灰掉提示「选择一个工作区开始」），没有顶栏 `SessionHeaderChip` 与「决策」标签页，且**右侧栏停在折叠状态不会自动展开 `BizSim` 简报**。

## 根因

- **Trigger → Mechanism → Symptom**:
  1. 当 `packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `liveLinkedSessionId` 返回空串时，`openCase` 回退到 `sessions.create({ cwd: workspacePath, agentPreset: 'lead' })`（创建空白草稿会话）并调用 `/bizsim/session/enter`（`mode: 'view'`），随后执行 `activateCaseSession(ctx, sessionId, runPath)`；
  2. Creating with `{ cwd }`（而不走 `workspaceId` / 非空白激活语义）会让 DSH 宿主把空白会话放在 `hero` 阶段且工作区未绑定（「选择工作区」+「未分组」）；
  3. 更致命的是 `activateCaseSession` 先调用 `uiWorkspace.openSession(sessionId)`（异步切换路由与右侧栏归属），紧接着**同步**执行 `markAutoOpenedSession(sessionId)` + `sidebarRight.openTab(KIND, { params: { section: 'brief' } })`。由于此时 `sidebarRight.mounted` 尚未切换到新 `sessionId`，`openTab` 落空，且 `hasAutoOpenedSession(sessionId)` 已被提前置为 `true`——等到新会话内 `CaseProgressDock` 稍后真正挂载执行 `useOneShotAutoOpen` 时，检查到 `hasAutoOpenedSession(sessionId)` 已为 `true` 而直接跳过，右侧栏永久保持收起。
- **Adjacent boundaries**: 复用已有活跃非空挂接会话的快路径必须保持正常；同时通过 `openCase` 打开带 `mode: 'view'` 语义的案件仍不能改写原案件 `state.json` 中的 owner `session_id`。
- **Falsifiable observation**: 在全新或仅含未挂接/失效 `session_id` 案件的工作区点击 `Cases -> 打开` 后，若左侧不落入「未分组 / 选择工作区」禁输入页且右侧栏真正自动展开并停在 `BizSim` 简报页，则证明问题已解决。

## 复现

1. 在含未挂接案件（如 `case-unlinked`）或跨 home 案件（`case-stale`）的工作区中进入 `Cases` 页面，点击「打开」。
2. 观察左栏归属、输入框状态与右侧边栏状态。
3. 实机截图与测试输出：`runtime/e2e/audit-r2/wave1/journey/J3-closed-brief.png`、`runtime/e2e/audit-r2/wave1/journey/J4-blocked-brief.png`、`runtime/e2e/audit-r2/wave2a/report.json`（`B1.openCase-stale-session-behavior`、`B1.openCase-unlinked-case-behavior`）。

## 本该红的检查

- `tests/contracts/cockpit-client.spec.mjs` 测试 `activateCaseSession` 时使用同步 stub 模拟 `sidebarRight.openTab`，未模拟 `uiWorkspace.openSession(sessionId)` 异步挂载右侧栏、以及在新建 `cwd` 会话下 DSH 仍处于 `选择工作区` 空白态的真实生命周期；`journey.mjs` `J3..J10` 此前因其他原因未在 CI 真跑。

## 修复编组

- 编组: solo
- 不并组: 属于 `openCase` / `activateCaseSession` 新建 viewer 会话激活与 `useOneShotAutoOpen` 时序契约。

## 修好判据

- 无论案件是否已有本地活跃会话，从 `Cases` 点击「打开」均正确归属原项目工作区（非 `未分组`）、右侧栏稳定自动展开 `BizSim` 简报（且不提前误耗尽 `markAutoOpenedSession`），同时不篡改原案件 `state.session_id`。
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session`

## 红绿证据

- 先红: `node --test --test-name-pattern="openCase does not burn one-shot auto-open token before sidebarRight mounts new viewer session" tests/contracts/cockpit-client.spec.mjs` -> AssertionError (`{ cwd: '/ws', agentPreset: 'lead' }` vs `{ workspaceId: 'w1', agentPreset: 'lead' }`)
- 后绿: `node --test tests/contracts/cockpit-client.spec.mjs` -> 57/57 pass
- 变异: `pnpm backlog:prove-red BUG-294-cases-open-unlinked-or-stale-session-still-blank-hero`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 7a0914a6..2017a0a5 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -3102,38 +3102,6 @@ function liveLinkedSessionId(sessions, listed, options) {
   return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
 }
 
-function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
-  if (!sidebarRight || typeof sidebarRight.openTab !== 'function' || hasAutoOpenedSession(sessionId)) return;
-  var mounted = sidebarRight.mounted;
-  var fire = function () {
-    if (hasAutoOpenedSession(sessionId)) return;
-    markAutoOpenedSession(sessionId);
-    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-  };
-  if (!mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId) {
-    fire();
-    return;
-  }
-  if (typeof mounted.subscribe === 'function') {
-    var dispose = null;
-    var check = function () {
-      if (hasAutoOpenedSession(sessionId)) {
-        if (typeof dispose === 'function') dispose();
-        return;
-      }
-      if (mounted.getSnapshot() === sessionId) {
-        if (typeof dispose === 'function') dispose();
-        fire();
-      }
-    };
-    dispose = mounted.subscribe(check);
-    if (mounted.getSnapshot() === sessionId) {
-      if (typeof dispose === 'function') dispose();
-      fire();
-    }
-  }
-}
-
 function activateCaseSession(ctx, sessionId, runPath) {
   var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
   if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
@@ -3141,22 +3109,13 @@ function activateCaseSession(ctx, sessionId, runPath) {
   }
   uiWorkspace.openSession(sessionId);
   var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
-  if (runPath) {
-    triggerAutoOpenWhenMounted(sidebarRight, sessionId);
+  if (runPath && sidebarRight && typeof sidebarRight.openTab === 'function' && !hasAutoOpenedSession(sessionId)) {
+    markAutoOpenedSession(sessionId);
+    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
   }
   return sessionId;
 }
 
-function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
-  if (typeof workspaceId === 'string' && workspaceId.trim() !== '') return workspaceId;
-  if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id;
-  if (listed && Array.isArray(listed.items) && workspacePath) {
-    var byPath = listed.items.find(function (item) { return item && item.path === workspacePath; });
-    if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id;
-  }
-  return '';
-}
-
 function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
       var mode = options && options.view ? 'view' : 'bind';
@@ -3177,10 +3136,9 @@ function openCase(ctx, workspaceId, runPath, options) {
         ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
         : null;
       var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
-      var resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
-      var request = resolvedWorkspaceId
-        ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
-        : { cwd: workspacePath, agentPreset: 'lead' };
+      var request = workspacePath
+        ? { cwd: workspacePath, agentPreset: 'lead' }
+        : { workspaceId: workspaceId, agentPreset: 'lead' };
       return Promise.resolve()
         .then(function () {
           return sessions.create(request);
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index cbba7a8c..7a8889fb 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -19,38 +19,6 @@ function liveLinkedSessionId(sessions, listed, options) {
   return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
 }
 
-function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
-  if (!sidebarRight || typeof sidebarRight.openTab !== 'function' || hasAutoOpenedSession(sessionId)) return;
-  var mounted = sidebarRight.mounted;
-  var fire = function () {
-    if (hasAutoOpenedSession(sessionId)) return;
-    markAutoOpenedSession(sessionId);
-    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-  };
-  if (!mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId) {
-    fire();
-    return;
-  }
-  if (typeof mounted.subscribe === 'function') {
-    var dispose = null;
-    var check = function () {
-      if (hasAutoOpenedSession(sessionId)) {
-        if (typeof dispose === 'function') dispose();
-        return;
-      }
-      if (mounted.getSnapshot() === sessionId) {
-        if (typeof dispose === 'function') dispose();
-        fire();
-      }
-    };
-    dispose = mounted.subscribe(check);
-    if (mounted.getSnapshot() === sessionId) {
-      if (typeof dispose === 'function') dispose();
-      fire();
-    }
-  }
-}
-
 function activateCaseSession(ctx, sessionId, runPath) {
   var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
   if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
@@ -58,22 +26,13 @@ function activateCaseSession(ctx, sessionId, runPath) {
   }
   uiWorkspace.openSession(sessionId);
   var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
-  if (runPath) {
-    triggerAutoOpenWhenMounted(sidebarRight, sessionId);
+  if (runPath && sidebarRight && typeof sidebarRight.openTab === 'function' && !hasAutoOpenedSession(sessionId)) {
+    markAutoOpenedSession(sessionId);
+    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
   }
   return sessionId;
 }
 
-function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
-  if (typeof workspaceId === 'string' && workspaceId.trim() !== '') return workspaceId;
-  if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id;
-  if (listed && Array.isArray(listed.items) && workspacePath) {
-    var byPath = listed.items.find(function (item) { return item && item.path === workspacePath; });
-    if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id;
-  }
-  return '';
-}
-
 export function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
       var mode = options && options.view ? 'view' : 'bind';
@@ -94,10 +53,9 @@ export function openCase(ctx, workspaceId, runPath, options) {
         ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
         : null;
       var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
-      var resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
-      var request = resolvedWorkspaceId
-        ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
-        : { cwd: workspacePath, agentPreset: 'lead' };
+      var request = workspacePath
+        ? { cwd: workspacePath, agentPreset: 'lead' }
+        : { workspaceId: workspaceId, agentPreset: 'lead' };
       return Promise.resolve()
         .then(function () {
           return sessions.create(request);
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`、`activateCaseSession`、`resolveCaseWorkspaceId`、`triggerAutoOpenWhenMounted`）
- `packages/bizsim-pack/src/client/client.js`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`useOneShotAutoOpen`）
- `packages/bizsim-pack/src/client/store.mjs`（`hasAutoOpenedSession`、`markAutoOpenedSession`）
- `tests/contracts/cockpit-client.spec.mjs`
