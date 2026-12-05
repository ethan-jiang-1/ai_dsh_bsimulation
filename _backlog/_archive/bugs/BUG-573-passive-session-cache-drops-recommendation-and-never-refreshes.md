---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-573-passive-session-cache-drops-recommendation-and-never-refreshes RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-573: useCases 写入 passiveBySession 丢弃结论推荐且刷新永不更新，侧栏会话悬浮态长期过时

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions"）规定左侧栏会话行标记（`SessionRowMark`）与悬浮卡（`SessionRowHover`）通过被动投影缓存实时反映案件状态。
- **实际观察**（核对 `packages/bizsim-pack/src/client/store.mjs:369-377` 与 `surfaces/ambient.mjs:250-269` 并用双轮刷新脚本验证）：
  1. **丢弃结论推荐（`recommendation`）**：`POST /bizsim/cases` 已返回每个案件的 `run.recommendation`（如 `conditional_go`），但 `useCases` 写入 `passiveBySession[run.sessionId]` 时仅存了 `{ run, readiness, ask }`，完全丢弃 `recommendation`。导致鼠标悬停左侧栏未打开过的会话行（`SessionRowHover`）只能看到就绪度（`有已记录的缺口`）而非决策结论（`有条件进入`），与已打开会话的悬浮卡片显示不一致。
  2. **刷新永不更新（永久陈旧）**：第 372 行使用 `&& !passiveBySession[run.sessionId]` 守卫，一旦某个会话被首次写入（包括曾处于空白无案件态被标为 `{ data: null, noCase: true }`，或早期处于 `not_ready` / `frame_run`），此后无论用户点击多少次 `Cases` 刷新、案件已推进到 `ready` / `go` / 新建案件绑定，`passiveBySession[run.sessionId]` 都**永远不会更新**，左侧栏行标记与悬浮态永久停留在过期状态直至手动打开该会话。

## 根因

- **Trigger**：用户打开/刷新 `Cases` 列表（调用 `useCases`），而某些会话此前已被记录在 `passiveBySession` 中（如新建空白会话 `noCase: true`，或案件在后台推进了阶段/结论）。
- **Mechanism**：`store.mjs`（`useCases`）在回填 `passiveBySession[run.sessionId]` 时未携带 `brief.call.recommendation`（仅对 `ready`/`ready_with_gaps` 且非 `legacy` 案件），且以 `!passiveBySession[run.sessionId]` 粗暴跳过已有缓存项，未区分「完整投影缓存」与「`noCase` / 早期种子缓存」。
- **Boundary**：已由 `/bizsim/projection` 加载的完整投影缓存不应被较粗的 `useCases` 行降级覆盖；非 BizSim 会话仍须保持 `noCase: true` 不渲染标记。
- **Falsifier**：
  1. 第一轮 `useCases` 写入 `sess-1` 为 `not_ready` / `frame_run`，第二轮刷新 `sess-1` 为 `ready` / `go` / `pending: null`：修复前 `getCachedProjection('sess-1')` 仍停留在 `not_ready` / `frame_run`；修复后同步更新并通知 `SessionRowMark` / `SessionRowHover` 重渲染。
  2. 首次写入 `case-rich`（`ready_with_gaps` + `conditional_go`）后渲染 `SessionRowHover`：修复前显示 `有已记录的缺口`，修复后显示 `有条件进入`。

## 复现

1. 用 Node 调用 `useCases` 对同一 `sess-1` 连续两次加载 `/bizsim/cases`：
   - 第 1 次：`{ ready: 'not_ready', pending: 'frame_run', recommendation: null }`
   - 第 2 次：`{ ready: 'ready', pending: null, recommendation: 'go' }`
2. 检查 `getCachedProjection('sess-1')`：仍为 `{"noCase":false,"data":{"run":{"id":"..."},"readiness":{"state":"not_ready"},"ask":{"hitl":{"type":"frame_run"}}}}`（既未更新阶段也无 `recommendation`）。
3. 对 `case-rich`（`ready: 'ready_with_gaps', recommendation: 'conditional_go'`）首次填充后渲染 `SessionRowHover`，仅输出 `BizSim: case-rich 有已记录的缺口` 而非 `有条件进入`。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-surface.spec.mjs` 仅测试了首次从空缓存到填充的一次性通知，未测试二次刷新更新、`noCase -> bound` 跃迁以及 `recommendation` 保真。

## 修复编组

- 编组: owner
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-571`, `BUG-553`, `BUG-561`, `BUG-568`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-surface.spec.mjs :: BUG-573: useCases populates passiveBySession with ready recommendation and refreshes seeded/noCase entries without downgrading full projections
## 红绿证据

- 先红: AssertionError: useCases dropped conditional_go recommendation and kept passive cache permanently stale
- 后绿: tests/contracts/cockpit-surface.spec.mjs :: BUG-573 PASS
- 变异: `pnpm backlog:prove-red BUG-573-passive-session-cache-drops-recommendation-and-never-refreshes`

```diff
diff --git b/packages/bizsim-pack/src/client/enhancements.mjs a/packages/bizsim-pack/src/client/enhancements.mjs
index 585ab57e..31ea2177 100644
--- b/packages/bizsim-pack/src/client/enhancements.mjs
+++ a/packages/bizsim-pack/src/client/enhancements.mjs
@@ -6,3 +6,3 @@ import { BizSimMark, openCockpitTab } from './helpers.mjs';
 import { saveSettingsDraft, settingsEntry, updateSettings } from './settings.mjs';
-import { onStoreData, onStoreSubscribe, refreshAllProjections, refreshProjection, store } from './store.mjs';
+import { onStoreSubscribe, refreshAllProjections, refreshProjection, store } from './store.mjs';
 import { isDshDefaultWorkspacePath } from './surfaces/intake-actions.mjs';
@@ -101,17 +101,2 @@ function registerCommands(ctx, commandUi, t) {
 
-function desiredWatchTargets(entry, dir) {
-  var runPath = entry && entry.data && entry.data.run && typeof entry.data.run.path === 'string'
-    ? entry.data.run.path.trim()
-    : '';
-  if (!runPath) return dir ? [dir] : [];
-  return [
-    runPath,
-    runPath + '/assessment',
-    runPath + '/basis',
-    runPath + '/scenarios',
-    runPath + '/deliverables',
-    runPath + '/panel',
-  ];
-}
-
 function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
@@ -122,20 +107,22 @@ function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
   var streamsByKey = {};
-  var openWatch = function (key, sid, targetPath) {
-    var map = streamsByKey[key] || (streamsByKey[key] = {});
-    if (map[targetPath]) return;
+  var attach = function (key) {
+    if (!key || !/^session:/.test(key) || streamsByKey[key]) return;
+    var sid = key.slice('session:'.length);
+    var sessions = getService(scope, 'sessions') || (ctx && ctx.sessions);
+    var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null;
+    var rec = snap && snap.byId ? snap.byId[sid] : null;
+    var dir = rec && rec.cwd;
+    if (!dir) return;
     try {
       var stream = remote.$stream({
-        name: 'bizsim:' + targetPath,
-        open: function (lifetime) { return wf.changes(sid, targetPath, lifetime); },
+        name: 'bizsim:' + dir,
+        open: function (lifetime) { return wf.changes(sid, dir, lifetime); },
         ended: function () { return new Error('bizsim watch ended'); },
       });
-      map[targetPath] = stream;
+      streamsByKey[key] = stream;
       Promise.resolve().then(async function () {
         for await (var item of stream) {
-          if (!streamsByKey[key] || streamsByKey[key][targetPath] !== stream) break;
+          if (!streamsByKey[key]) break;
           if (item && item.value && item.value.kind === 'ready' && typeof item.accept === 'function') item.accept();
-          if (item && item.value && item.value.kind === 'change') {
-            refreshProjection(key);
-            attach(key);
-          }
+          if (item && item.value && item.value.kind === 'change') refreshProjection(key);
         }
@@ -146,26 +133,7 @@ function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
   };
-  var attach = function (key) {
-    if (!key || !/^session:/.test(key)) return;
-    var sid = key.slice('session:'.length);
-    var dir = sessionCwdOf(ctx, sid) || sessionCwdOf(scope, sid);
-    var targets = desiredWatchTargets(store[key], dir);
-    var map = streamsByKey[key];
-    if (map) {
-      Object.keys(map).forEach(function (existing) {
-        if (targets.indexOf(existing) < 0) {
-          var old = map[existing];
-          delete map[existing];
-          if (old && typeof old.dispose === 'function') old.dispose();
-        }
-      });
-    }
-    targets.forEach(function (targetPath) { openWatch(key, sid, targetPath); });
-  };
   var detach = function (key) {
-    var map = streamsByKey[key];
-    if (!map) return;
+    var stream = streamsByKey[key];
+    if (!stream) return;
     delete streamsByKey[key];
-    Object.keys(map).forEach(function (p) {
-      if (map[p] && typeof map[p].dispose === 'function') map[p].dispose();
-    });
+    if (typeof stream.dispose === 'function') stream.dispose();
   };
@@ -179,9 +147,4 @@ function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
   });
-  var unsubData = onStoreData(function (key) {
-    var current = store[key];
-    if (current && (current.started || current.listeners.length > 0)) attach(key);
-  });
   return function () {
     unsubStore();
-    unsubData();
     Object.keys(streamsByKey).forEach(detach);
diff --git b/packages/bizsim-pack/src/client/store.mjs a/packages/bizsim-pack/src/client/store.mjs
index 0ddd65d9..6a6b1614 100644
--- b/packages/bizsim-pack/src/client/store.mjs
+++ a/packages/bizsim-pack/src/client/store.mjs
@@ -10,3 +10,2 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     var passiveBySession = {};
-    var passiveSeeded = {};
     var passiveListeners = {};
@@ -17,3 +16,2 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     var subscribeHooks = [];
-    var dataHooks = [];
 
@@ -50,2 +48,3 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     }
+
     function notifyPassive(sessionId) {
@@ -54,2 +53,3 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     }
+
     export function usePassiveProjection(sessionId) {
@@ -59,3 +59,4 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
         var fn = function () { setTick(function (v) { return v + 1; }); };
-        (passiveListeners[sessionId] = passiveListeners[sessionId] || []).push(fn);
+        if (!passiveListeners[sessionId]) passiveListeners[sessionId] = [];
+        passiveListeners[sessionId].push(fn);
         return function () {
@@ -68,2 +69,3 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     }
+
     export function onStoreReset(fn) {
@@ -71,2 +73,3 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     }
+
     export function onStoreSubscribe(fn) {
@@ -74,21 +77,39 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       if (subscribeHooks.indexOf(fn) < 0) subscribeHooks.push(fn);
-      return function () { subscribeHooks = subscribeHooks.filter(function (item) { return item !== fn; }); };
+      return function () {
+        subscribeHooks = subscribeHooks.filter(function (item) { return item !== fn; });
+      };
     }
-    export function onStoreData(fn) {
-      if (typeof fn !== 'function') return function () {};
-      if (dataHooks.indexOf(fn) < 0) dataHooks.push(fn);
-      return function () { dataHooks = dataHooks.filter(function (item) { return item !== fn; }); };
+
+    export function getCachedProjection(sessionId) {
+      if (!sessionId) return null;
+      return passiveBySession[sessionId] || null;
     }
-    export function getCachedProjection(sessionId) { return sessionId ? (passiveBySession[sessionId] || null) : null; }
+
     export function refreshProjection(key) {
-      var current = key ? store[key] : null;
+      if (!key) return;
+      var current = store[key];
       if (current && (current.started || current.listeners.length > 0)) load(key);
     }
-    export function refreshAllProjections() { Object.keys(store).forEach(refreshProjection); }
+
+    export function refreshAllProjections() {
+      Object.keys(store).forEach(function (key) {
+        var current = store[key];
+        if (current && (current.started || current.listeners.length > 0)) load(key);
+      });
+    }
     export function entry(key) {
-      if (!store[key]) store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false, seq: { value: 0 } };
+      if (!store[key]) {
+        store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false, seq: { value: 0 } };
+      }
       return store[key];
     }
-    export function snapshot(current) { return { loading: current.loading, data: current.data, error: current.error, failure: current.failure }; }
-    export function notify(current) { var next = snapshot(current); for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next); }
+    export function snapshot(current) {
+      // `failure` is the classified refusal; dropping it here is what let the
+      // panels fall back to the error branch for every non-200.
+      return { loading: current.loading, data: current.data, error: current.error, failure: current.failure };
+    }
+    export function notify(current) {
+      var next = snapshot(current);
+      for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
+    }
     export function schedule(key) {
@@ -96,2 +117,4 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       if (current.timer) clearTimeout(current.timer);
+      // A response that lands after the last subscriber left must not rearm
+      // the poll; a new subscriber starts it again through subscribe().
       if (!current.started || current.listeners.length === 0) return;
@@ -100,5 +123,14 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
     }
-    export function pause(key) { var current = store[key]; if (!current) return; if (current.timer) clearTimeout(current.timer); current.timer = null; }
+    export function pause(key) {
+      var current = store[key];
+      if (!current) return;
+      if (current.timer) clearTimeout(current.timer);
+      current.timer = null;
+    }
+    // A key is either a run path or `session:<id>`; the host resolves the
+    // session's bound run, so the client never has to know a run path.
     export function projectionUrl(key, detail) {
-      var base = /^session:/.test(key) ? '/bizsim/projection?session=' + encodeURIComponent(key.slice('session:'.length)) : '/bizsim/projection?run=' + encodeURIComponent(key);
+      var base = /^session:/.test(key)
+        ? '/bizsim/projection?session=' + encodeURIComponent(key.slice('session:'.length))
+        : '/bizsim/projection?run=' + encodeURIComponent(key);
       return detail ? base + '&detail=' + detail : base;
@@ -138,4 +170,4 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
             var hitSid = key.slice('session:'.length);
+            // A 200 empty projection is the host's no-run answer (BUG-329): a passive miss like the old 404.
             var miss = data && data.code === 'no-run';
-            delete passiveSeeded[hitSid];
             passiveBySession[hitSid] = miss ? { data: null, noCase: true } : { data: data, noCase: false };
@@ -144,3 +176,2 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
           notify(current);
-          dataHooks.slice().forEach(function (fn) { fn(key); });
           schedule(key);
@@ -159,3 +190,2 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
             var missSid = key.slice('session:'.length);
-            delete passiveSeeded[missSid];
             passiveBySession[missSid] = { data: null, noCase: true };
@@ -194,7 +224,13 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       React.useEffect(function () {
-        if (!cwd) { setView({ loading: false, data: null, error: 'no-workspace', failure: null }); return undefined; }
-        setView({ loading: true, data: null, error: null, failure: null });
-        var unsubscribe = subscribe(cwd, setView);
+        if (!cwd) {
+          setView({ loading: false, data: null, error: 'no-workspace' });
+          return undefined;
+        }
+        setView({ loading: true, data: null, error: null });
+        var unsubscribe = subscribe(cwd, function (next) { setView(next); });
         var focus = function () { load(cwd); };
-        var visibility = function () { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd); else load(cwd); };
+        var visibility = function () {
+          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd);
+          else load(cwd);
+        };
         if (typeof window !== 'undefined') window.addEventListener('focus', focus);
@@ -333,18 +369,8 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
             rows.forEach(function (ws) {
-              (ws && Array.isArray(ws.runs) ? ws.runs : []).forEach(function (run) {
-                if (!run || !run.isRun || !run.sessionId) return;
-                var prev = passiveBySession[run.sessionId];
-                if (prev && !prev.noCase && !passiveSeeded[run.sessionId]) return;
-                var canRec = run.ready === 'ready' || run.ready === 'ready_with_gaps';
-                passiveSeeded[run.sessionId] = true;
-                passiveBySession[run.sessionId] = {
-                  noCase: false,
-                  data: {
-                    run: { id: run.slug, path: run.path },
-                    readiness: { state: run.ready || 'not_ready' },
-                    brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
-                    ask: { hitl: run.pending ? { type: run.pending } : null },
-                  },
-                };
-                notifyPassive(run.sessionId);
+              var runs = ws && Array.isArray(ws.runs) ? ws.runs : [];
+              runs.forEach(function (run) {
+                if (run && run.isRun && run.sessionId && !passiveBySession[run.sessionId]) {
+                  passiveBySession[run.sessionId] = { noCase: false, data: { run: { id: run.slug, path: run.path }, readiness: { state: run.ready || 'not_ready' }, ask: { hitl: run.pending ? { type: run.pending } : null } } };
+                  notifyPassive(run.sessionId);
+                }
               });
@@ -368,4 +394,4 @@ import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';
       Object.keys(store).forEach(function (key) { pause(key); });
-      store = {}; passiveBySession = {}; passiveSeeded = {}; passiveListeners = {}; autoOpenedSessions = {};
-      decisionViewCount = 0; decisionViewListeners = []; subscribeHooks = []; dataHooks = [];
+      store = {}; passiveBySession = {}; passiveListeners = {}; autoOpenedSessions = {};
+      decisionViewCount = 0; decisionViewListeners = []; subscribeHooks = [];
       resetHooks.forEach(function (fn) { fn(); });
```

## 修复关联

- `packages/bizsim-pack/src/client/store.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
