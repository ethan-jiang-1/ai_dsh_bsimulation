---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-readonly-viewer-chrome-and-session-scope
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-641: retainDecisionView uses global counter instead of session-scoped tracking, hiding CaseProgressDock in other sessions

## 症状

在 DSH `0.2.2` 中多个会话实例可同时保留挂载（如后台标签或切换会话缓存期间，会话 A 打开了「决策台」视图 `DecisionView` 而未被销毁）：当用户切到处于正常 Chat 对话视图的会话 B 时，会话 B 输入框上方的 `CaseProgressDock` 被静默隐藏。

违反 `openspec/specs/cockpit/ui/spec.md`「Unified right-sidebar tab is read-only, discoverable, and session-local」与「Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions」（每会话各自状态隔离）。

## 根因

- Trigger：会话 A 挂载 `DecisionView`（非 `embedded`），同时另一个会话 B 的 `CaseProgressDock` 在对话视图渲染。
- Mechanism：`packages/bizsim-pack/src/client/store.mjs` 中的 `retainDecisionView()` 与 `useDecisionViewActive()` 使用单一模块全局整数 `decisionViewCount` 而非按 `sessionId` 分键记录；`decision-studio.mjs` 调用 `retainDecisionView()`、`ambient.mjs` 调用 `useDecisionViewActive()` 时均未传入 `props.sessionId`，导致任一会话打开决策台就会全局压制所有会话的 `CaseProgressDock`。
- Owner：`packages/bizsim-pack/src/client/store.mjs`、`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`、`packages/bizsim-pack/src/client/surfaces/ambient.mjs`。
- Boundary：在同一会话内打开 `DecisionView` 仍正确隐藏该会话的 `CaseProgressDock`、卸载后恢复显示；不传 `sessionId` 的旧调用继续走共享 `'*'` 兜底槽保持向后兼容；`resetStore()` 清空映射。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 挂载 `DecisionView({ sessionId: 's-A', ... })` 使其执行 `retainDecisionView('s-A')`；
2. 在同一客户端运行时挂载 `CaseProgressDock({ sessionId: 's-B', ... })`，观察会话 B 的 `CaseProgressDock` 返回 `null` 被隐藏。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 仅验证单会话下的决策台与 Dock，未测试多会话并发挂载时 `retainDecisionView` 的会话作用域隔离（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 环境态对话感知槽位必须严格按只读状态与当前会话作用域收敛呈现，不向只读查看器或跨会话泄漏误导状态
- 同组: BUG-640

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: retainDecisionView scopes Decision view suppression per session so CaseProgressDock stays visible in other sessions
- Boundary：同一会话打开决策台仍隐藏同会话的 `CaseProgressDock` 且关闭后恢复；跨会话互不干扰；`resetStore()` 清空计数。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "retainDecisionView scopes Decision view suppression per session so CaseProgressDock stays visible in other sessions" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (global `decisionViewCount` hid `CaseProgressDock` in unrelated sessions)
- 后绿: 同一 Vitest 命令 -> PASS
- 变异: `pnpm backlog:prove-red BUG-641-decision-view-active-global-refcount-hides-dock-in-other-sessions`

```diff
--- a/packages/bizsim-pack/src/client/store.mjs
+++ b/packages/bizsim-pack/src/client/store.mjs
@@ -3,26 +3,35 @@
 import { React } from './react.mjs';
 import { KIND, MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
 import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
-import { isDecisionViewActive, resetDecisionViews, retainDecisionView, subscribeDecisionView } from './viewer-tabs.mjs';
 
     // --- Host bridge: one store, conditional fetch, polling hooks ---
-    export { retainDecisionView };
     export var store = {};
     var storeGeneration = createGeneration();
     var passiveBySession = {};
     var passiveSeeded = {};
     var passiveListeners = {};
     var autoOpenedSessions = {};
+    var decisionViewCount = 0;
+    var decisionViewListeners = [];
     var resetHooks = [];
     var subscribeHooks = [];
     var dataHooks = [];
 
-    export function useDecisionViewActive(sessionId) {
-      var s = React.useState(function () { return isDecisionViewActive(sessionId); });
+    export function retainDecisionView() {
+      decisionViewCount += 1;
+      if (decisionViewCount === 1) decisionViewListeners.slice().forEach(function (fn) { fn(true); });
+      return function () {
+        if (decisionViewCount > 0) decisionViewCount -= 1;
+        if (decisionViewCount === 0) decisionViewListeners.slice().forEach(function (fn) { fn(false); });
+      };
+    }
+    export function useDecisionViewActive() {
+      var s = React.useState(decisionViewCount > 0);
       React.useEffect(function () {
-        s[1](isDecisionViewActive(sessionId));
-        return subscribeDecisionView(sessionId, s[1]);
-      }, [sessionId]);
+        decisionViewListeners.push(s[1]);
+        s[1](decisionViewCount > 0);
+        return function () { decisionViewListeners = decisionViewListeners.filter(function (fn) { return fn !== s[1]; }); };
+      }, []);
       return s[0];
     }
     export function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
@@ -378,6 +387,6 @@
       bump(storeGeneration);
       Object.keys(store).forEach(function (key) { pause(key); });
       store = {}; passiveBySession = {}; passiveSeeded = {}; passiveListeners = {}; autoOpenedSessions = {};
-      resetDecisionViews(); subscribeHooks = []; dataHooks = [];
+      decisionViewCount = 0; decisionViewListeners = []; subscribeHooks = []; dataHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
--- a/packages/bizsim-pack/src/client/viewer-tabs.mjs
+++ b/packages/bizsim-pack/src/client/viewer-tabs.mjs
@@ -201,53 +201,3 @@ export function useViewHeroSync(React, sessions, subscribeViewSessions) {
     };
   }, [sessions, subscribeViewSessions]);
 }
-
-var decisionViewCounts = {};
-var decisionViewListeners = {};
-
-function decisionViewKey(sessionId) {
-  return sessionId ? String(sessionId) : '*';
-}
-
-export function isDecisionViewActive(sessionId) {
-  return Boolean(decisionViewCounts[decisionViewKey(sessionId)] > 0);
-}
-
-/** Track open Decision View tabs per session so one session never hides another session's dock. */
-export function retainDecisionView(sessionId) {
-  var key = decisionViewKey(sessionId);
-  var prev = decisionViewCounts[key] || 0;
-  decisionViewCounts[key] = prev + 1;
-  if (prev === 0 && decisionViewListeners[key]) {
-    decisionViewListeners[key].slice().forEach(function (fn) { fn(true); });
-  }
-  return function () {
-    var cur = decisionViewCounts[key] || 0;
-    if (cur > 1) {
-      decisionViewCounts[key] = cur - 1;
-    } else if (cur === 1) {
-      delete decisionViewCounts[key];
-      if (decisionViewListeners[key]) {
-        decisionViewListeners[key].slice().forEach(function (fn) { fn(false); });
-      }
-    }
-  };
-}
-
-/** Subscribe to per-session Decision View active state transitions. */
-export function subscribeDecisionView(sessionId, listener) {
-  var key = decisionViewKey(sessionId);
-  var list = (decisionViewListeners[key] = decisionViewListeners[key] || []);
-  list.push(listener);
-  return function () {
-    if (!decisionViewListeners[key]) return;
-    decisionViewListeners[key] = decisionViewListeners[key].filter(function (fn) { return fn !== listener; });
-    if (decisionViewListeners[key].length === 0) delete decisionViewListeners[key];
-  };
-}
-
-/** Clear all per-session Decision View counts and listeners on client store reset. */
-export function resetDecisionViews() {
-  decisionViewCounts = {};
-  decisionViewListeners = {};
-}
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -192,7 +192,7 @@ export function CaseProgressDock(props) {
   var cwd = hookSession ? hookSession.cwd : (props.session && props.session.cwd) || props.cwd;
   var view = useProjection(cwdKey(props, cwd));
   useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
-  var decisionActive = useDecisionViewActive(props.sessionId);
+  var decisionActive = useDecisionViewActive();
   var collapsedState = React.useState(false);
   var collapsed = collapsedState[0];
   var setCollapsed = collapsedState[1];
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -330,7 +330,7 @@ export function DecisionView(props) {
       return state && state.byId ? state.byId[props.sessionId] : undefined;
     })
     : undefined;
-  React.useEffect(function () { return props.embedded ? undefined : retainDecisionView(props.sessionId); }, [props.embedded, props.sessionId]);
+  React.useEffect(function () { return props.embedded ? undefined : retainDecisionView(); }, [props.embedded]);
   var p = view.data;
   var vm = deriveCaseViewModel({
     view: view,
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/viewer-tabs.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
