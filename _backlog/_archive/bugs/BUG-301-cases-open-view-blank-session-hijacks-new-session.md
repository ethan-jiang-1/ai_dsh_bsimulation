---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-view-blank-session-no-hijack
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; 116/116 client+host+e2e tests PASS
---

# BUG-301: Cases 打开已有会话的案件后点「新会话」，新建会话被旧案件劫持

## 症状

在存在多个案件的项目中，用户从左栏「案件 (`Cases`)」点击「打开」查看某个已挂接其他会话的案件（`mode: 'view'`，未在打开的会话中发送消息）后，再点击顶部或工作区栏的「新会话」（期望得到一个未绑定任何案件的全新空会话，右栏 `Brief` 显示「这个会话还没有打开案件」），结果新建的会话却仍然带着刚才浏览的旧案件（如 `case-rich`）的 `CaseProgressDock` 与 `Brief` / `DecisionView`。

实测证据：`runtime/e2e/audit-r3/wave1/journey/J12-no-case-session.png` 与 `runtime/e2e/audit-r3/wave1/journey/report.json`（`J12 no-case-session FAIL`：`no-case state: false`、`no stale brief: false`）。

## 根因

触发链路：`Cases -> 打开`（以 `mode: 'view'` 打开案件）→ `openCase` 调用 `/bizsim/session/enter` 设置了该会话的 `workingDirectory = <oldCase>` → 用户未在此会话发消息，该会话仍保持 `blank === true` 且未归档 → 用户点击「新会话」→ DSH `uiWorkspace.startSession` / `createInWorkspace`（`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` `createInWorkspace`）按 `summary.blank && summary.cwd === workspace.path && !archived.includes(id)` 复用工作区内首个未归档空白会话 → **直接复用了刚才那个仍指向旧案件的 viewer 空白会话**。

`packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `blankWorkspaceMembers` 仅在「再次调用 `openCase(..., { view: true })` 时」清理*此前更早的* viewer 空白会话，并不会阻止 DSH「新会话」复用*当前这一次*尚未归档的 viewer 空白会话。

## 复现

1. 在包含 2 个以上案件（其中 `case-rich` 已挂接任意 `session-*`）的工作区启动 `dsh --profile bizsim`；
2. 点击左侧「案件」→ 点击 `case-rich` 的「打开」（`mode: 'view'`），不发送任何消息；
3. 点击左侧栏顶部「新会话」（或运行 `node probes/e2e/journey.mjs --only J12`）；
4. 打开右侧栏 `BizSim -> 简报` 或查看输入区上方 `CaseProgressDock`：仍显示 `case-rich`，而非「这个会话还没有打开案件」。

## 本该红的检查

`probes/e2e/journey.mjs` (`J12 no-case-session`) 已在真实浏览后尝试通过 `新会话` 验证无案空白态，但因 E2E 探针未在门禁重跑导致合入前未发现；现有 `tests/contracts/` 仅通过 mock 验证 `blankWorkspaceMembers` 传递了旧会话列表，未覆盖「打开 viewer 后直接点 DSH `新会话`」的真实 blank reuse 语义。

## 修复编组

- 编组: solo
- 共同契约: 从「案件」以只读预览方式进入已有案件并离开/新开会话时，DSH「新会话」不得复用绑定在旧 `workingDirectory`（run dir）上的空白 viewer 会话。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs :: clicking New session after Cases view open does not reuse run-bound blank viewer`
- 真机验证: `probes/e2e/journey.mjs` (`J12 no-case-session`) 实跑变绿。

## 红绿证据

- 先红: `node --test tests/contracts/cockpit-cases-client.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` (`clicking New session after Cases view open does not reuse run-bound blank viewer` FAIL: `session-1 !== session-1`, `400 !== 200`)
- 后绿: `node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/lib/host/host-workspace.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` 116/116 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-301-cases-open-view-blank-session-hijacks-new-session`

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 04d67aa2..45696859 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -3187,8 +3187,2 @@ function Cases(props) {
 
-var viewSessions = {};
-
-onStoreReset(function () {
-  viewSessions = {};
-});
-
 function readHttpError(response) {
@@ -3288,98 +3282,2 @@ function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
 
-function syncRetiredSessions(workspaces, retired) {
-  var list = Array.isArray(retired) ? retired : [];
-  if (list.length === 0) return Promise.resolve();
-  for (var idx = 0; idx < list.length; idx += 1) {
-    delete viewSessions[list[idx]];
-  }
-  if (!workspaces || typeof workspaces.archiveSession !== 'function') return Promise.resolve();
-  return Promise.all(list.map(function (id) {
-    try {
-      return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
-        console.warn('bizsim: retired viewer archive sync failed', error);
-      });
-    } catch (error) {
-      console.warn('bizsim: retired viewer archive sync failed', error);
-      return Promise.resolve();
-    }
-  })).then(function () { return undefined; });
-}
-
-function postSessionEnter(body) {
-  return fetch('/bizsim/session/enter', {
-    method: 'POST',
-    headers: { 'Content-Type': 'application/json' },
-    body: JSON.stringify(body),
-    cache: 'no-store',
-  });
-}
-
-function retireWorkspaceViewers(ctx, workspaceId) {
-  var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
-  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
-  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
-    ? workspaces.list.getSnapshot()
-    : null;
-  var workspace = listed && Array.isArray(listed.items)
-    ? listed.items.find(function (item) { return item && (item.workspaceId === workspaceId || item.id === workspaceId); })
-    : null;
-  if (!workspace || !workspace.path || !sessions) return Promise.resolve();
-  var candidates = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true);
-  if (candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve();
-  return postSessionEnter({ mode: 'retire', workspace: workspace.path, candidates: candidates }).then(function (response) {
-    if (!response.ok) return undefined;
-    return response.json().then(function (body) {
-      return syncRetiredSessions(workspaces, body && body.retired);
-    }, function () { return undefined; });
-  }, function () { return undefined; });
-}
-
-function wrapUiWorkspace(ctx, uiWorkspace) {
-  if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
-  if (uiWorkspace.__bizsimViewerGuard) return function () {};
-  var originalOpenWorkspace = uiWorkspace.openWorkspace;
-  var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
-    return retireWorkspaceViewers(ctx, workspaceId)
-      .catch(function (error) {
-        console.warn('bizsim: viewer retire before new session failed', error);
-      })
-      .then(function () {
-        return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
-      });
-  };
-  uiWorkspace.openWorkspace = wrappedOpenWorkspace;
-  uiWorkspace.__bizsimViewerGuard = wrappedOpenWorkspace;
-  return function () {
-    if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
-      uiWorkspace.openWorkspace = originalOpenWorkspace;
-    }
-    delete uiWorkspace.__bizsimViewerGuard;
-  };
-}
-
-function installViewerReuseGuard(ctx) {
-  var direct = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined) || ctx.uiWorkspace;
-  if (direct && typeof direct.openWorkspace === 'function') {
-    return wrapUiWorkspace(ctx, direct);
-  }
-  if (typeof ctx.inject !== 'function') return function () {};
-  var restore = null;
-  ctx.inject(['uiWorkspace'], function (scope) {
-    var target = (scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : undefined)
-      || (scope && scope.uiWorkspace)
-      || (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined)
-      || ctx.uiWorkspace;
-    if (!target || typeof target.openWorkspace !== 'function') return;
-    if (scope && typeof scope.effect === 'function') {
-      scope.effect(function () { return wrapUiWorkspace(ctx, target); }, 'bizsim: viewer reuse guard');
-    } else {
-      restore = wrapUiWorkspace(ctx, target);
-    }
-  });
-  return function () {
-    if (typeof restore === 'function') restore();
-    restore = null;
-  };
-}
-
 function openCase(ctx, workspaceId, runPath, options) {
@@ -3426,3 +3324,8 @@ function openCase(ctx, workspaceId, runPath, options) {
           }
-          return postSessionEnter(body).then(function (response) {
+          return fetch('/bizsim/session/enter', {
+            method: 'POST',
+            headers: { 'Content-Type': 'application/json' },
+            body: JSON.stringify(body),
+            cache: 'no-store',
+          }).then(function (response) {
             if (!response.ok) {
@@ -3430,3 +3333,2 @@ function openCase(ctx, workspaceId, runPath, options) {
             }
-            if (mode === 'view') viewSessions[sessionId] = true;
             // The host archived these to stop blank reuse; the client's own
@@ -3436,3 +3338,14 @@ function openCase(ctx, workspaceId, runPath, options) {
             return response.json().then(function (body) {
-              return syncRetiredSessions(workspaces, body && body.retired).then(function () { return sessionId; });
+              var retired = body && Array.isArray(body.retired) ? body.retired : [];
+              if (retired.length === 0 || !workspaces || typeof workspaces.archiveSession !== 'function') return sessionId;
+              return Promise.all(retired.map(function (id) {
+                try {
+                  return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
+                    console.warn('bizsim: retired viewer archive sync failed', error);
+                  });
+                } catch (error) {
+                  console.warn('bizsim: retired viewer archive sync failed', error);
+                  return Promise.resolve();
+                }
+              })).then(function () { return sessionId; });
             }, function () { return sessionId; });
@@ -3451,8 +3364,5 @@ function openCase(ctx, workspaceId, runPath, options) {
      * rest stay as a fallback for a session whose cached projection is missing.
-     * When `onlyViewers` is true (new-session preflight), limit to sessions
-     * tracked in `viewSessions` or whose cached `workingDirectory` differs from
-     * `workspacePath` so normal blank drafts incur no request.
      * A missing list is a no-op, never an error.
      */
-    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers) {
+    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath) {
       try {
@@ -3473,5 +3383,3 @@ function openCase(ctx, workspaceId, runPath, options) {
           var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
-          var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
-          if (onlyViewers && !viewSessions[id] && !boundElsewhere) continue;
-          if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
+          if (workingDirectory === runPath) matches.push(id);
           else rest.push(id);
@@ -4633,8 +4541,3 @@ function mountEnhancements(ctx, t) {
       ctx.effect(function () {
-        var disposeStyles = injectSurfaceStyles();
-        var disposeGuard = installViewerReuseGuard(ctx);
-        return function () {
-          if (typeof disposeGuard === 'function') disposeGuard();
-          if (typeof disposeStyles === 'function') disposeStyles();
-        };
+        return injectSurfaceStyles();
       }, 'bizsim: surface styles');
diff --git b/packages/bizsim-pack/src/client/registration.mjs a/packages/bizsim-pack/src/client/registration.mjs
index fe76dd3e..f25941cd 100644
--- b/packages/bizsim-pack/src/client/registration.mjs
+++ a/packages/bizsim-pack/src/client/registration.mjs
@@ -9,3 +9,3 @@ import { chipNode } from './primitives.mjs';
 import { injectSurfaceStyles } from './shell.mjs';
-import { chooseProject, createNewCase, installViewerReuseGuard, openCase } from './surfaces/actions.mjs';
+import { chooseProject, createNewCase, openCase } from './surfaces/actions.mjs';
 import { CaseProgressDock, DeliverableTurnCard, SessionHeaderChip, SessionRowHover, SessionRowMark } from './surfaces/ambient.mjs';
@@ -66,8 +66,3 @@ import { EN } from './dictionaries-en.mjs';
       ctx.effect(function () {
-        var disposeStyles = injectSurfaceStyles();
-        var disposeGuard = installViewerReuseGuard(ctx);
-        return function () {
-          if (typeof disposeGuard === 'function') disposeGuard();
-          if (typeof disposeStyles === 'function') disposeStyles();
-        };
+        return injectSurfaceStyles();
       }, 'bizsim: surface styles');
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 311289f1..13ec1246 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -3,9 +3,3 @@
 import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
-import { hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab } from '../store.mjs';
-
-var viewSessions = {};
-
-onStoreReset(function () {
-  viewSessions = {};
-});
+import { hasAutoOpenedSession, tryAutoOpenCockpitTab } from '../store.mjs';
 
@@ -106,98 +100,2 @@ function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
 
-function syncRetiredSessions(workspaces, retired) {
-  var list = Array.isArray(retired) ? retired : [];
-  if (list.length === 0) return Promise.resolve();
-  for (var idx = 0; idx < list.length; idx += 1) {
-    delete viewSessions[list[idx]];
-  }
-  if (!workspaces || typeof workspaces.archiveSession !== 'function') return Promise.resolve();
-  return Promise.all(list.map(function (id) {
-    try {
-      return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
-        console.warn('bizsim: retired viewer archive sync failed', error);
-      });
-    } catch (error) {
-      console.warn('bizsim: retired viewer archive sync failed', error);
-      return Promise.resolve();
-    }
-  })).then(function () { return undefined; });
-}
-
-function postSessionEnter(body) {
-  return fetch('/bizsim/session/enter', {
-    method: 'POST',
-    headers: { 'Content-Type': 'application/json' },
-    body: JSON.stringify(body),
-    cache: 'no-store',
-  });
-}
-
-function retireWorkspaceViewers(ctx, workspaceId) {
-  var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
-  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
-  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
-    ? workspaces.list.getSnapshot()
-    : null;
-  var workspace = listed && Array.isArray(listed.items)
-    ? listed.items.find(function (item) { return item && (item.workspaceId === workspaceId || item.id === workspaceId); })
-    : null;
-  if (!workspace || !workspace.path || !sessions) return Promise.resolve();
-  var candidates = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true);
-  if (candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve();
-  return postSessionEnter({ mode: 'retire', workspace: workspace.path, candidates: candidates }).then(function (response) {
-    if (!response.ok) return undefined;
-    return response.json().then(function (body) {
-      return syncRetiredSessions(workspaces, body && body.retired);
-    }, function () { return undefined; });
-  }, function () { return undefined; });
-}
-
-function wrapUiWorkspace(ctx, uiWorkspace) {
-  if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
-  if (uiWorkspace.__bizsimViewerGuard) return function () {};
-  var originalOpenWorkspace = uiWorkspace.openWorkspace;
-  var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
-    return retireWorkspaceViewers(ctx, workspaceId)
-      .catch(function (error) {
-        console.warn('bizsim: viewer retire before new session failed', error);
-      })
-      .then(function () {
-        return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
-      });
-  };
-  uiWorkspace.openWorkspace = wrappedOpenWorkspace;
-  uiWorkspace.__bizsimViewerGuard = wrappedOpenWorkspace;
-  return function () {
-    if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
-      uiWorkspace.openWorkspace = originalOpenWorkspace;
-    }
-    delete uiWorkspace.__bizsimViewerGuard;
-  };
-}
-
-export function installViewerReuseGuard(ctx) {
-  var direct = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined) || ctx.uiWorkspace;
-  if (direct && typeof direct.openWorkspace === 'function') {
-    return wrapUiWorkspace(ctx, direct);
-  }
-  if (typeof ctx.inject !== 'function') return function () {};
-  var restore = null;
-  ctx.inject(['uiWorkspace'], function (scope) {
-    var target = (scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : undefined)
-      || (scope && scope.uiWorkspace)
-      || (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined)
-      || ctx.uiWorkspace;
-    if (!target || typeof target.openWorkspace !== 'function') return;
-    if (scope && typeof scope.effect === 'function') {
-      scope.effect(function () { return wrapUiWorkspace(ctx, target); }, 'bizsim: viewer reuse guard');
-    } else {
-      restore = wrapUiWorkspace(ctx, target);
-    }
-  });
-  return function () {
-    if (typeof restore === 'function') restore();
-    restore = null;
-  };
-}
-
 export function openCase(ctx, workspaceId, runPath, options) {
@@ -244,3 +142,8 @@ export function openCase(ctx, workspaceId, runPath, options) {
           }
-          return postSessionEnter(body).then(function (response) {
+          return fetch('/bizsim/session/enter', {
+            method: 'POST',
+            headers: { 'Content-Type': 'application/json' },
+            body: JSON.stringify(body),
+            cache: 'no-store',
+          }).then(function (response) {
             if (!response.ok) {
@@ -248,3 +151,2 @@ export function openCase(ctx, workspaceId, runPath, options) {
             }
-            if (mode === 'view') viewSessions[sessionId] = true;
             // The host archived these to stop blank reuse; the client's own
@@ -254,3 +156,14 @@ export function openCase(ctx, workspaceId, runPath, options) {
             return response.json().then(function (body) {
-              return syncRetiredSessions(workspaces, body && body.retired).then(function () { return sessionId; });
+              var retired = body && Array.isArray(body.retired) ? body.retired : [];
+              if (retired.length === 0 || !workspaces || typeof workspaces.archiveSession !== 'function') return sessionId;
+              return Promise.all(retired.map(function (id) {
+                try {
+                  return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
+                    console.warn('bizsim: retired viewer archive sync failed', error);
+                  });
+                } catch (error) {
+                  console.warn('bizsim: retired viewer archive sync failed', error);
+                  return Promise.resolve();
+                }
+              })).then(function () { return sessionId; });
             }, function () { return sessionId; });
@@ -269,8 +182,5 @@ export function openCase(ctx, workspaceId, runPath, options) {
      * rest stay as a fallback for a session whose cached projection is missing.
-     * When `onlyViewers` is true (new-session preflight), limit to sessions
-     * tracked in `viewSessions` or whose cached `workingDirectory` differs from
-     * `workspacePath` so normal blank drafts incur no request.
      * A missing list is a no-op, never an error.
      */
-    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers) {
+    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath) {
       try {
@@ -291,5 +201,3 @@ export function openCase(ctx, workspaceId, runPath, options) {
           var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
-          var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
-          if (onlyViewers && !viewSessions[id] && !boundElsewhere) continue;
-          if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
+          if (workingDirectory === runPath) matches.push(id);
           else rest.push(id);
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 1b3cc18f..1b6b38e9 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -398,3 +398,2 @@ function sessionEnterRoute(ctx) {
       candidates: payload.candidates,
-      workspace: payload.workspace,
     });
diff --git b/packages/bizsim-pack/src/host/workspace.mjs a/packages/bizsim-pack/src/host/workspace.mjs
index 00576c83..2e16af6d 100644
--- b/packages/bizsim-pack/src/host/workspace.mjs
+++ a/packages/bizsim-pack/src/host/workspace.mjs
@@ -243,26 +243,14 @@ export async function retirePriorViewers(ctx, { workspace, keep = null, candidat
 /**
- * Bind one live session to a run, (mode `view`) point its working directory at
- * the run without claiming ownership, or (mode `retire`) archive passed blank
- * run-bound viewer candidates in a workspace. Returns `{ run, retired }` or
- * `{ error }`; it never throws, because a binding failure must leave the
- * session usable.
+ * Bind one live session to a run, or (mode `view`) point its working directory
+ * at the run without claiming ownership. A view request also retires the blank
+ * workspace members it offered, so an old read-only viewer cannot stay reusable.
+ * Returns `{ run, retired }` or `{ error }`; it never throws, because a binding
+ * failure must leave the session usable.
  * @param {any} ctx
- * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view'|'retire', candidates?: string[], workspace?: string }} [options]
+ * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view', candidates?: string[] }} [options]
  */
-export async function enterSession(ctx, { sessionId, run, mode = 'bind', candidates = [], workspace: requestedWorkspace } = {}) {
-  if (!['bind', 'view', 'retire'].includes(mode)) return { error: `mode must be bind|view|retire (got ${mode})` };
-  if (mode === 'retire') {
-    if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') {
-      return { error: 'workspace is required for mode=retire' };
-    }
-    let retired = [];
-    try {
-      retired = await retirePriorViewers(ctx, { workspace: requestedWorkspace, keep: null, candidates });
-    } catch {
-      retired = [];
-    }
-    return { run: null, retired };
-  }
+export async function enterSession(ctx, { sessionId, run, mode = 'bind', candidates = [] } = {}) {
   if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' };
   if (typeof run !== 'string' || run === '') return { error: 'run is required' };
+  if (!['bind', 'view'].includes(mode)) return { error: `mode must be bind|view (got ${mode})` };
   let agent = null;
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts`
- `probes/e2e/journey.mjs` (`J12`)
