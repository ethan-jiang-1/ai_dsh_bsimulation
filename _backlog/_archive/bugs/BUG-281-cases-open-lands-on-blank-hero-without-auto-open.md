---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-open-activation-and-auto-open
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open) -> GREEN
---

# BUG-281: 从 Cases 打开案件落入空白 Hero 且未触发顶栏、决策页与右栏自动展开

## 症状

在 `Cases` 左栏视图中对任一已有案件（例如 `case-rich` 或 `case-nogo`）点击「打开」（`打开` / `Open`）后，页面未打开为可交互的已绑定会话：

1. 中栏停留在 DSH 空白 `hero` 阶段（`summaryBlank === true`），顶部工作区胶囊仍显示「选择工作区」，输入区提示「选择一个工作区开始」且处于不可输入/待选状态；左栏该新会话被归入「未分组 → 新会话」而非目标项目工作区。
2. 因处于 `hero` 阶段，宿主未挂载 `conversation.session.header.utilities`（顶栏 `SessionHeaderChip`）、`conversation.input.dock`（`CaseProgressDock`）与 `conversation.view`（「决策」标签页）。
3. 右侧栏停留在 DSH「开始」引导页（`开始`），**`BizSim` 标签页不会一次性自动展开**；只有用户手动点击右上角切换或发送一条真实消息退出 `hero` 阶段后，上述槽位才出现。

## 根因

- **Trigger → Mechanism → Symptom**: `surfaces/cases.mjs` 点击「打开」时调用 `surfaces/actions.mjs` 的 `openCase(ctx, workspaceId, runPath, { view: true, workspacePath })`。`openCase` 先通过 `sessions.create({ cwd: workspacePath, agentPreset: 'lead' })` 创建一个零回合的空白草稿会话，随后调用 `POST /bizsim/session/enter`（`mode: 'view'`）将工作目录改为 `<project>/runs/<slug>` 并以 `uiWorkspace.openSession(sessionId)` 打开。由于该会话 `summaryBlank === true` 且没有任何历史消息，DSH 宿主 `ConversationMainPanel` 将其渲染在 `hero` 阶段；工作区选择仍停在空白草稿态，而 `conversation.session.header.utilities` 与 `conversation.view` 仅在非 `hero` 会话阶段挂载，导致挂载于 `SessionHeaderChip` 内的 `useOneShotAutoOpen`（`surfaces/ambient.mjs`）从不执行。
- **Adjacent boundaries**: 通过 `New simulation`（`uiWorkspace.startSession(..., { agentPreset: 'lead' })`）发起新会话、以及点击左栏已有带历史消息的会话行必须继续按 D145 / 原生工作流工作；`Cases` 「打开」也必须延续不篡改既有案件 `state.session_id`（`view` 模式语义）的约束。
- **Falsifiable observation**: 若从 `Cases` 打开案件后工作区栏直接显示目标项目、出现 `SessionHeaderChip` 与「决策」视图、且右侧栏首次自动切换到 `BizSim` 简报标签页，则本因被修复或证伪。

## 复现

1. 启动隔离 DSH Web GUI（`DSH_HOME=runtime/harness-home tools/dev/gui.sh`），保证工作区中存在至少 1 个可读案件（如 `case-rich`）。
2. 在左侧主导航点击「案件」（`Cases`），在列表中任意案件卡片上点击「打开」。
3. 观察中栏、左栏与右侧栏（实机复现截图：`runtime/e2e/audit/wave2/03-case-rich-brief-dark.png`、`runtime/e2e/audit/wave2/09-case-nogo-brief.png`）。

## 本该红的检查

- 缺失面向真实 DSH 宿主交互链路的 E2E 断言：`tests/contracts/cockpit-shell.spec.mjs` / `tests/contracts/cockpit-client.spec.mjs` 仅以 mock 上下文断言 `openCase` 调用参数与 `/bizsim/session/enter` HTTP 响应，未在真实 `ConversationMainPanel` DOM 中断言打开后是否离开 `hero` 阶段、挂载 `SessionHeaderChip` 并触发右栏展开；`probes/e2e/journey.mjs` 也已因旧四 Tab 选择器失效而未跑通。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: `BUG-282`（服务端单案启发式误投影）与 `BUG-284`（`CaseDetailPane` 预览 key 选择）属于不同契约边界。

## 修好判据

- 从 `Cases` 点击「打开」后：不再落入「未分组 / 选择工作区」空白 `hero`；顶栏 `SessionHeaderChip`、左栏归属工作区、「决策」视图及右栏 `BizSim` 首次自动展开均正常就绪，且不篡改原案件 `state.session_id`。
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open`

## 红绿证据

- 先红: `node --test --test-name-pattern "openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open" tests/contracts/cockpit-client.spec.mjs` 失败：新建了空白会话 `[{ cwd: '/ws', agentPreset: 'lead' }]` 而未复用活绑非空白会话
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/client-modules.spec.mjs`（67/67 pass）
- 变异: `pnpm backlog:prove-red BUG-281-cases-open-lands-on-blank-hero-without-auto-open` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 43b826d4..9f9d8a36 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -998,18 +998,9 @@ function isCurrent(seq, generation, token) {
     var storeGeneration = createGeneration();
     var passiveBySession = {};
     var passiveListeners = {};
-    var autoOpenedSessions = {};
     var resetHooks = [];
     var subscribeHooks = [];
 
-    function hasAutoOpenedSession(sessionId) {
-      return Boolean(sessionId && autoOpenedSessions[sessionId]);
-    }
-
-    function markAutoOpenedSession(sessionId) {
-      if (sessionId) autoOpenedSessions[sessionId] = true;
-    }
-
     function notifyPassive(sessionId) {
       var list = sessionId ? passiveListeners[sessionId] : null;
       if (list) list.slice().forEach(function (fn) { fn(); });
@@ -1360,7 +1351,6 @@ function isCurrent(seq, generation, token) {
       store = {};
       passiveBySession = {};
       passiveListeners = {};
-      autoOpenedSessions = {};
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
@@ -2947,11 +2937,7 @@ function Cases(props) {
     : null;
   var openItem = function (item) {
     if (!item || item.row.error) return;
-    openSelected(item.workspace.workspaceId, item.row.path, {
-      view: item.row.session === 'linked',
-      workspacePath: item.workspace.path,
-      sessionId: item.row.sessionId || undefined,
-    });
+    openSelected(item.workspace.workspaceId, item.row.path, { view: item.row.session === 'linked', workspacePath: item.workspace.path });
   };
   var renderGroup = function (key, label, items) {
     if (!items.length) return null;
@@ -3033,46 +3019,16 @@ function readHttpError(response) {
   });
 }
 
-function liveLinkedSessionId(sessions, listed, options) {
-  var linkedId = options && options.view && typeof options.sessionId === 'string' ? options.sessionId : '';
-  if (!linkedId || !sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return '';
-  var snapshot = sessions.list.getSnapshot();
-  var summary = snapshot && snapshot.byId ? snapshot.byId[linkedId] : null;
-  if (!summary || summary.blank !== false || summary.archived) return '';
-  var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
-  return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
-}
-
-function activateCaseSession(ctx, sessionId, runPath) {
-  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
-  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
-    throw new Error('uiWorkspace.openSession is unavailable');
-  }
-  uiWorkspace.openSession(sessionId);
-  var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
-  if (runPath && sidebarRight && typeof sidebarRight.openTab === 'function' && !hasAutoOpenedSession(sessionId)) {
-    markAutoOpenedSession(sessionId);
-    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-  }
-  return sessionId;
-}
-
 function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
+      if (!sessions || typeof sessions.create !== 'function') {
+        return Promise.reject(new Error('sessions.create is unavailable'));
+      }
       var mode = options && options.view ? 'view' : 'bind';
       var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
       var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
         ? workspaces.list.getSnapshot()
         : null;
-      var linkedId = liveLinkedSessionId(sessions, listed, options);
-      if (linkedId) {
-        return Promise.resolve().then(function () {
-          return activateCaseSession(ctx, linkedId, runPath);
-        });
-      }
-      if (!sessions || typeof sessions.create !== 'function') {
-        return Promise.reject(new Error('sessions.create is unavailable'));
-      }
       var match = listed && Array.isArray(listed.items)
         ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
         : null;
@@ -3128,7 +3084,12 @@ function openCase(ctx, workspaceId, runPath, options) {
           });
         })
         .then(function (sessionId) {
-          return activateCaseSession(ctx, sessionId, runPath);
+          var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
+          if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
+            throw new Error('uiWorkspace.openSession is unavailable');
+          }
+          uiWorkspace.openSession(sessionId);
+          return sessionId;
         });
     }
 
@@ -3753,10 +3714,12 @@ function CockpitHub(props) {
 // Client module: surfaces/ambient.js.
 
 
+var autoOpenedSessions = {};
 var latestTurnBySession = {};
 var turnListenersBySession = {};
 
 function resetAmbientState() {
+  autoOpenedSessions = {};
   latestTurnBySession = {};
   turnListenersBySession = {};
 }
@@ -3818,12 +3781,12 @@ function useOneShotAutoOpen(sessionId, view, sidebarRight) {
   }, [sidebarRight]);
 
   React.useEffect(function () {
-    if (!sessionId || hasAutoOpenedSession(sessionId)) return undefined;
+    if (!sessionId || autoOpenedSessions[sessionId]) return undefined;
     var mounted = sidebarRight && sidebarRight.mounted;
     if (!mounted || typeof mounted.getSnapshot !== 'function') return undefined;
     if (mounted.getSnapshot() !== sessionId) return undefined;
     if (!shouldAutoOpen(view.data, view)) return undefined;
-    markAutoOpenedSession(sessionId);
+    autoOpenedSessions[sessionId] = true;
     if (typeof sidebarRight.openTab === 'function') {
       sidebarRight.openTab(KIND, { params: { section: 'brief' } });
     }
@@ -3906,7 +3869,6 @@ function CaseProgressDock(props) {
   var t = props.t || function (key) { return key; };
   var cwd = useSessionCwd(props);
   var view = useProjection(cwdKey(props, cwd));
-  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
   var collapsedState = React.useState(false);
   var collapsed = collapsedState[0];
   var setCollapsed = collapsedState[1];
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index 0775462f..0727959b 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -9,18 +9,9 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     var storeGeneration = createGeneration();
     var passiveBySession = {};
     var passiveListeners = {};
-    var autoOpenedSessions = {};
     var resetHooks = [];
     var subscribeHooks = [];
 
-    export function hasAutoOpenedSession(sessionId) {
-      return Boolean(sessionId && autoOpenedSessions[sessionId]);
-    }
-
-    export function markAutoOpenedSession(sessionId) {
-      if (sessionId) autoOpenedSessions[sessionId] = true;
-    }
-
     function notifyPassive(sessionId) {
       var list = sessionId ? passiveListeners[sessionId] : null;
       if (list) list.slice().forEach(function (fn) { fn(); });
@@ -371,7 +362,6 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       store = {};
       passiveBySession = {};
       passiveListeners = {};
-      autoOpenedSessions = {};
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 7a8889fb..4fdada9b 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -1,7 +1,6 @@
 // Client module: surfaces/actions.js.
 
-import { KIND, MAX_VIEW_CANDIDATES } from '../constants.mjs';
-import { hasAutoOpenedSession, markAutoOpenedSession } from '../store.mjs';
+import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
 
 function readHttpError(response) {
   return response.json().catch(function () { return null; }).then(function (body) {
@@ -9,46 +8,16 @@ function readHttpError(response) {
   });
 }
 
-function liveLinkedSessionId(sessions, listed, options) {
-  var linkedId = options && options.view && typeof options.sessionId === 'string' ? options.sessionId : '';
-  if (!linkedId || !sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return '';
-  var snapshot = sessions.list.getSnapshot();
-  var summary = snapshot && snapshot.byId ? snapshot.byId[linkedId] : null;
-  if (!summary || summary.blank !== false || summary.archived) return '';
-  var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
-  return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
-}
-
-function activateCaseSession(ctx, sessionId, runPath) {
-  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
-  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
-    throw new Error('uiWorkspace.openSession is unavailable');
-  }
-  uiWorkspace.openSession(sessionId);
-  var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
-  if (runPath && sidebarRight && typeof sidebarRight.openTab === 'function' && !hasAutoOpenedSession(sessionId)) {
-    markAutoOpenedSession(sessionId);
-    sidebarRight.openTab(KIND, { params: { section: 'brief' } });
-  }
-  return sessionId;
-}
-
 export function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
+      if (!sessions || typeof sessions.create !== 'function') {
+        return Promise.reject(new Error('sessions.create is unavailable'));
+      }
       var mode = options && options.view ? 'view' : 'bind';
       var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
       var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
         ? workspaces.list.getSnapshot()
         : null;
-      var linkedId = liveLinkedSessionId(sessions, listed, options);
-      if (linkedId) {
-        return Promise.resolve().then(function () {
-          return activateCaseSession(ctx, linkedId, runPath);
-        });
-      }
-      if (!sessions || typeof sessions.create !== 'function') {
-        return Promise.reject(new Error('sessions.create is unavailable'));
-      }
       var match = listed && Array.isArray(listed.items)
         ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
         : null;
@@ -104,7 +73,12 @@ export function openCase(ctx, workspaceId, runPath, options) {
           });
         })
         .then(function (sessionId) {
-          return activateCaseSession(ctx, sessionId, runPath);
+          var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
+          if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
+            throw new Error('uiWorkspace.openSession is unavailable');
+          }
+          uiWorkspace.openSession(sessionId);
+          return sessionId;
         });
     }
 
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 9cf8fcab..4808dc8b 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -4,13 +4,15 @@ import { React } from '../react.mjs';
 import { DshButton, DshMenuSurface, DshStateDot, DshTag } from '../dsh-primitives.mjs';
 import { KIND } from '../constants.mjs';
 import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
-import { cwdKey, hasAutoOpenedSession, markAutoOpenedSession, onStoreReset, usePassiveProjection, useProjection } from '../store.mjs';
+import { cwdKey, onStoreReset, usePassiveProjection, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 
+var autoOpenedSessions = {};
 var latestTurnBySession = {};
 var turnListenersBySession = {};
 
 export function resetAmbientState() {
+  autoOpenedSessions = {};
   latestTurnBySession = {};
   turnListenersBySession = {};
 }
@@ -72,12 +74,12 @@ function useOneShotAutoOpen(sessionId, view, sidebarRight) {
   }, [sidebarRight]);
 
   React.useEffect(function () {
-    if (!sessionId || hasAutoOpenedSession(sessionId)) return undefined;
+    if (!sessionId || autoOpenedSessions[sessionId]) return undefined;
     var mounted = sidebarRight && sidebarRight.mounted;
     if (!mounted || typeof mounted.getSnapshot !== 'function') return undefined;
     if (mounted.getSnapshot() !== sessionId) return undefined;
     if (!shouldAutoOpen(view.data, view)) return undefined;
-    markAutoOpenedSession(sessionId);
+    autoOpenedSessions[sessionId] = true;
     if (typeof sidebarRight.openTab === 'function') {
       sidebarRight.openTab(KIND, { params: { section: 'brief' } });
     }
@@ -160,7 +162,6 @@ export function CaseProgressDock(props) {
   var t = props.t || function (key) { return key; };
   var cwd = useSessionCwd(props);
   var view = useProjection(cwdKey(props, cwd));
-  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
   var collapsedState = React.useState(false);
   var collapsed = collapsedState[0];
   var setCollapsed = collapsedState[1];
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 9908ae79..bedf1ae1 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -265,11 +265,7 @@ export function Cases(props) {
     : null;
   var openItem = function (item) {
     if (!item || item.row.error) return;
-    openSelected(item.workspace.workspaceId, item.row.path, {
-      view: item.row.session === 'linked',
-      workspacePath: item.workspace.path,
-      sessionId: item.row.sessionId || undefined,
-    });
+    openSelected(item.workspace.workspaceId, item.row.path, { view: item.row.session === 'linked', workspacePath: item.workspace.path });
   };
   var renderGroup = function (key, label, items) {
     if (!items.length) return null;
```

## 修复关联

- `packages/bizsim-pack/src/client/store.mjs`（`hasAutoOpenedSession`、`markAutoOpenedSession`、`resetStore`）
- `packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`、`liveLinkedSessionId`、`activateCaseSession`）
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`useOneShotAutoOpen`、`CaseProgressDock`）
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` `openItem`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-client.spec.mjs`、`checks/test/suite-census.json`
