---
status: 已修
opened: 2026-11-27
severity: P1
fix: ambient-sidebar-reactive-cache
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 7 - SessionRowMark re-renders reactively when passive cache populates after mount) -> GREEN
---

# BUG-283: 会话建案或绑定后左栏 SessionRowMark 与悬停简报未响应式出现

## 症状

在活跃会话首次通过 H0（`bsim init`）建案并自动绑定，或通过 `/bizsim/session/enter` 绑定案件后：

- 中栏 `SessionHeaderChip`、`CaseProgressDock` 与右侧栏 `BizSim` 简报均已实时出现；
- 但左栏工作区树中该会话行前置的 `SessionRowMark`（小罗盘图标）仍为 `0` 个（不显示），且悬停该行时 `SessionRowHover` 简报摘要也不出现（`rowHoverVisible: false`）。直到触发左栏列表重挂载或新建其他会话重绘后，该历史行才突然显示出 `SessionRowMark`。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/ambient.mjs` 中的 `SessionRowMark` 与 `SessionRowHover` 直接在渲染函数内同步调用 `store.mjs` 的 `getCachedProjection(props.sessionId)` 读取 `passiveBySession[sessionId]`，而未通过 `React.useEffect` + `useState` 订阅 `session:<id>` 或 `passiveBySession` 变更通知；同时 `store.mjs` 在 `fetch` 完成更新 `passiveBySession` 时只通知注册在对应 `entry(key).listeners` 上的订阅者，左栏会话行在初始挂载时因 `cached` 尚为 `null` 而返回 `null`，后续投影到达时组件不会收到重渲染触发。
- **Adjacent boundaries**: 按 D5 约束，`SessionRowMark` 与 `SessionRowHover` 仍禁止因渲染大量历史列表行而主动发起 N+1 `/bizsim/projection` 请求风暴，必须继续保持只读缓存消费 + 轻量版本号/事件订阅；普通非 BizSim 会话仍须保持静默返回 `null`。
- **Falsifiable observation**: 若 `SessionRowMark` / `SessionRowHover` 订阅 `passiveBySession` 更新通知后，在真机 H0 建案完成或 `/bizsim/session/enter` 后无需切会话/刷新页面即实时出现在左栏对应会话行，则本根因成立并修复。

## 复现

1. 在隔离 DSH Web GUI 启动新会话（工作区为真实 BizSim 项目）。
2. 通过 H0 完成建案绑定（或运行实时同步脚本绑定案件），不刷新页面、不新建第二条会话。
3. 检查左栏该活跃会话行（`[data-slot="sidebar.session.row.leading"]` / `.bsim-row-mark`）并触发 hover（实机截图证据：`runtime/e2e/audit/wave3/01-live-active-brief-and-ambient.png`、`07-live-sidebar-hover.png`、`runtime/e2e/audit/wave3b/02-h0-bound-ui.png`；对比重绘后才出现的截图 `runtime/e2e/audit/wave3c/02-live-plain-silence.png`）。

## 本该红的检查

- 客户端单测仅验证「有预置缓存条目时 `SessionRowMark` 渲染」，未测「组件先以空缓存挂载，随后同会话投影才落库/回传时能否响应重绘」。

## 修复编组

- 编组: solo
- 不并组: 仅涉及 `store.mjs` 被动缓存发布与 `ambient.mjs` 左侧行槽位订阅。

## 修好判据

- 任意正在打开或刚完成 H0 建案绑定的会话，一旦 `store.mjs` 写入有效投影缓存，左栏当前可见的 `SessionRowMark`（及随后的 `SessionRowHover`）无需重建整棵列表即自动显示；普通非 BizSim 会话仍保持 `null` 且不触发额外请求风暴。
- 永久回归: `tests/contracts/cockpit-surface.spec.mjs` :: `SessionRowMark re-renders reactively when passive cache populates after mount`

## 红绿证据

- 先红: `node --test --test-name-pattern "SessionRowMark re-renders reactively when passive cache populates after mount" tests/contracts/cockpit-surface.spec.mjs` 失败：`AssertionError [ERR_ASSERTION]: populating passiveBySession must schedule re-render for mounted row slots`（`false !== true`）
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs`（64/64 pass）
- 变异: `pnpm backlog:prove-red BUG-283-sidebar-session-row-mark-missing-reactive-subscription` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 9f9d8a36..112d3e1c 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -997,31 +997,9 @@ function isCurrent(seq, generation, token) {
     var store = {};
     var storeGeneration = createGeneration();
     var passiveBySession = {};
-    var passiveListeners = {};
     var resetHooks = [];
     var subscribeHooks = [];
 
-    function notifyPassive(sessionId) {
-      var list = sessionId ? passiveListeners[sessionId] : null;
-      if (list) list.slice().forEach(function (fn) { fn(); });
-    }
-
-    function usePassiveProjection(sessionId) {
-      var setTick = React.useState(0)[1];
-      React.useEffect(function () {
-        if (!sessionId) return undefined;
-        var fn = function () { setTick(function (v) { return v + 1; }); };
-        if (!passiveListeners[sessionId]) passiveListeners[sessionId] = [];
-        passiveListeners[sessionId].push(fn);
-        return function () {
-          if (!passiveListeners[sessionId]) return;
-          passiveListeners[sessionId] = passiveListeners[sessionId].filter(function (item) { return item !== fn; });
-          if (passiveListeners[sessionId].length === 0) delete passiveListeners[sessionId];
-        };
-      }, [sessionId]);
-      return getCachedProjection(sessionId);
-    }
-
     function onStoreReset(fn) {
       if (typeof fn === 'function' && resetHooks.indexOf(fn) < 0) resetHooks.push(fn);
     }
@@ -1120,9 +1098,7 @@ function isCurrent(seq, generation, token) {
           current.failure = null;
           current.loading = false;
           if (/^session:/.test(key)) {
-            var hitSid = key.slice('session:'.length);
-            passiveBySession[hitSid] = { data: data, noCase: false };
-            notifyPassive(hitSid);
+            passiveBySession[key.slice('session:'.length)] = { data: data, noCase: false };
           }
           notify(current);
           schedule(key);
@@ -1138,9 +1114,7 @@ function isCurrent(seq, generation, token) {
           current.loading = false;
           if (current.failure.code === 'no-run') current.data = null;
           if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
-            var missSid = key.slice('session:'.length);
-            passiveBySession[missSid] = { data: null, noCase: true };
-            notifyPassive(missSid);
+            passiveBySession[key.slice('session:'.length)] = { data: null, noCase: true };
           }
           notify(current);
           schedule(key);
@@ -1327,7 +1301,6 @@ function isCurrent(seq, generation, token) {
                       ask: { hitl: run.pending ? { type: run.pending } : null },
                     },
                   };
-                  notifyPassive(run.sessionId);
                 }
               });
             });
@@ -1350,7 +1323,6 @@ function isCurrent(seq, generation, token) {
       Object.keys(store).forEach(function (key) { pause(key); });
       store = {};
       passiveBySession = {};
-      passiveListeners = {};
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
@@ -3909,7 +3881,7 @@ function CaseProgressDock(props) {
 
 function SessionRowMark(props) {
   var t = props.t || function (key) { return key; };
-  var cached = usePassiveProjection(props.sessionId);
+  var cached = getCachedProjection(props.sessionId);
   if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
   return React.createElement('span', {
     className: 'bsim-row-mark',
@@ -3920,7 +3892,7 @@ function SessionRowMark(props) {
 
 function SessionRowHover(props) {
   var t = props.t || function (key) { return key; };
-  var cached = usePassiveProjection(props.sessionId);
+  var cached = getCachedProjection(props.sessionId);
   if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
   var summary = callSummaryTag(t, cached.data);
   return React.createElement('div', { className: 'bsim-row-hover' },
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index 0727959b..1bed8bfd 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -8,31 +8,9 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     export var store = {};
     var storeGeneration = createGeneration();
     var passiveBySession = {};
-    var passiveListeners = {};
     var resetHooks = [];
     var subscribeHooks = [];
 
-    function notifyPassive(sessionId) {
-      var list = sessionId ? passiveListeners[sessionId] : null;
-      if (list) list.slice().forEach(function (fn) { fn(); });
-    }
-
-    export function usePassiveProjection(sessionId) {
-      var setTick = React.useState(0)[1];
-      React.useEffect(function () {
-        if (!sessionId) return undefined;
-        var fn = function () { setTick(function (v) { return v + 1; }); };
-        if (!passiveListeners[sessionId]) passiveListeners[sessionId] = [];
-        passiveListeners[sessionId].push(fn);
-        return function () {
-          if (!passiveListeners[sessionId]) return;
-          passiveListeners[sessionId] = passiveListeners[sessionId].filter(function (item) { return item !== fn; });
-          if (passiveListeners[sessionId].length === 0) delete passiveListeners[sessionId];
-        };
-      }, [sessionId]);
-      return getCachedProjection(sessionId);
-    }
-
     export function onStoreReset(fn) {
       if (typeof fn === 'function' && resetHooks.indexOf(fn) < 0) resetHooks.push(fn);
     }
@@ -131,9 +109,7 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
           current.failure = null;
           current.loading = false;
           if (/^session:/.test(key)) {
-            var hitSid = key.slice('session:'.length);
-            passiveBySession[hitSid] = { data: data, noCase: false };
-            notifyPassive(hitSid);
+            passiveBySession[key.slice('session:'.length)] = { data: data, noCase: false };
           }
           notify(current);
           schedule(key);
@@ -149,9 +125,7 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
           current.loading = false;
           if (current.failure.code === 'no-run') current.data = null;
           if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
-            var missSid = key.slice('session:'.length);
-            passiveBySession[missSid] = { data: null, noCase: true };
-            notifyPassive(missSid);
+            passiveBySession[key.slice('session:'.length)] = { data: null, noCase: true };
           }
           notify(current);
           schedule(key);
@@ -338,7 +312,6 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
                       ask: { hitl: run.pending ? { type: run.pending } : null },
                     },
                   };
-                  notifyPassive(run.sessionId);
                 }
               });
             });
@@ -361,7 +334,6 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       Object.keys(store).forEach(function (key) { pause(key); });
       store = {};
       passiveBySession = {};
-      passiveListeners = {};
       subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
     }
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 4808dc8b..dc722c52 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -4,7 +4,7 @@ import { React } from '../react.mjs';
 import { DshButton, DshMenuSurface, DshStateDot, DshTag } from '../dsh-primitives.mjs';
 import { KIND } from '../constants.mjs';
 import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
-import { cwdKey, onStoreReset, usePassiveProjection, useProjection } from '../store.mjs';
+import { cwdKey, getCachedProjection, onStoreReset, useProjection } from '../store.mjs';
 import { text, tr } from '../style.mjs';
 
 var autoOpenedSessions = {};
@@ -202,7 +202,7 @@ export function CaseProgressDock(props) {
 
 export function SessionRowMark(props) {
   var t = props.t || function (key) { return key; };
-  var cached = usePassiveProjection(props.sessionId);
+  var cached = getCachedProjection(props.sessionId);
   if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
   return React.createElement('span', {
     className: 'bsim-row-mark',
@@ -213,7 +213,7 @@ export function SessionRowMark(props) {
 
 export function SessionRowHover(props) {
   var t = props.t || function (key) { return key; };
-  var cached = usePassiveProjection(props.sessionId);
+  var cached = getCachedProjection(props.sessionId);
   if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
   var summary = callSummaryTag(t, cached.data);
   return React.createElement('div', { className: 'bsim-row-hover' },
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`SessionRowMark`、`SessionRowHover`）
- `packages/bizsim-pack/src/client/store.mjs`（`usePassiveProjection`、`notifyPassive`、`passiveListeners`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-surface.spec.mjs`、`checks/test/suite-census.json`
