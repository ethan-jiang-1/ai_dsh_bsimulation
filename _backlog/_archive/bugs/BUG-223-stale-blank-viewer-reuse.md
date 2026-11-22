---
status: 已修
opened: 2026-11-23
severity: P1
fix: retire-stale-viewers
review: agent
reviewed: 2026-11-23
reviewer: subagent:b7487949-6a86-464b-9adb-13326d7c703d
review_note: independent review PASS-WITH-FINDINGS; findings 1-4 fixed (any run-bound viewer, 200 cap, 2s budget/500ms reads, archive-sync diagnostic); finding 5 pre-existing; backlog:prove-red RED (not ok 1 - enterSession view retires a prior blank viewer and leaves the owner session) then GREEN; host 14/14, cockpit-client 46/46, client-modules 4/4; J12 page assertion unexecuted (probe cannot drive the New session control)
---

# BUG-223: An existing blank view session is still reused by the new session

## 症状

`case-view-transient` 之后，J12（开案件 → 新会话 → Cockpit）在一个已经有旧 viewer 的
workspace 上仍然失败：Cockpit 显示 `决策评审 · case-rich` 和上一份简报，而不是
`这个会话还没有打开案件`。同一会话的投影返回 200 + `case-rich`，不是 404 `no-run`。

违反 `openspec/specs/cockpit/spec.md` 的 “The Cases page opens a transient viewer
session” → “A new session follows”：

> A subsequent new session in the same workspace SHALL NOT reuse the viewer, and an
> unbound new session SHALL read as no-case.

观测（2026-11-23 01:46，真实 dev GUI + Chrome，`runtime/e2e-operator/project`）：

```text
PASS J10 process-narration
FAIL J12 no-case-session — no-case state; no stale brief
detail: 决策评审 · case-rich … Cash is not the binding constraint …
```

## 根因

触发：一个在 `case-view-transient` 修复**之前**创建的 blank view session 仍是 workspace
成员；用户打开任一案件，再点「新会话」。

机制（三段）：

1. 旧版 `openCase` 用 `sessions.create({ workspaceId })` 把 viewer 挂到 workspace；修复后
   新 viewer 用 `cwd` 创建、不挂成员，但旧 viewer 的成员关系不会被回溯清理。
2. DSH 的 `createInWorkspace` 只按 `summary.blank && summary.cwd === workspace.path &&
   workspace.sessionIds.includes(id)` 选 blank；`summary.cwd` 是 `header.cwd`（项目），
   旧 viewer 的 effective directory 仍是案件。
3. 复用走 `sessions.create({ workspaceId, sessionId })`；Host 只在没有 `turn/start` 时
   复用。复用本身不产生 turn，`blank` 不会翻 false，因此这个旧 viewer 会被**反复**选中，
   不是设计风险里说的 “reused once”。

证据：`session-6243c8a1…`（完整 id 在 `runtime/harness-home/storages/workspace.json`）

- `createdAt` 19:08:27（修复 `eb39b3ad` 19:12、归档 `7a7706b4` 19:14 之前 5 分钟）
- `identity.cwd` = `runtime/e2e-operator/project`
- `workingDirectory` = `runtime/e2e-operator/project/runs/case-rich`
- `sessionListMetadata.blank: true`，workspace `ff001fc1…` 的 `sessionIds` 成员
- `case-rich/state.json` 的 `session_id` = `session-a7dc…`，不是 6243

owner：pack 的 Cases open 流程遗留的 blank 成员（`openCase` 的历史创建方式）与 DSH 的
blank 复用语义交界；退役动作的 owner 是 pack 的 view 绑定路径（`enterSession`）加
Cases 客户端入口。

boundary：每个 run 的 owner session（`state.session_id === session`）不得退役；已有 turn /
真实用户消息的会话不得退役；`mode: view` 仍可读；显式 bind 仍读自己的 run；
`state.session_id` 不改；多 run 的 no-run 仍 404；退役失败/慢日志/预算耗尽不得阻止 view。
修复覆盖 workspace 的**所有 run**（不只看被打开的 case），因为 DSH 的复用谓词不看
effective directory：只清当前 case 会留下另一个 case 的旧 viewer 继续被复用。

证伪：若 J12 的新会话 id 与旧 viewer 不同、且投影是 404 `no-run`，或旧 viewer 在复用前
已被退役，则本判断不成立。

## 复现

真实入口（dev GUI + Chrome/CDP）：

```sh
bash tools/dev/gui.sh restart --workspace runtime/e2e-operator/project --json
node probes/e2e/journey.mjs --only J10,J12 \
  --workspace runtime/e2e-operator/project --out runtime/e2e/journey-bug223
```

修复前：`PASS J10`、`FAIL J12 — no-case state; no stale brief`（报告见
`runtime/e2e/journey-bug223/report.json`）。J10 打开 `case-rich`，J12 点「新会话」；
复用的是 workspace 里的旧 blank viewer，不是 J10 新创建的 transient viewer。

确定入口（永久回归）：`tests/lib/host/host-workspace.spec.mjs` 里的 host 用例播种
“旧 blank viewer + owner + 非 blank 会话”，走 `enterSession` view；客户端用例断言
Cases open 把 blank 成员候选交给 host。测试在修复前必须红。

## 本该红的检查

BUG-185 的永久回归（`tests/contracts/cockpit-client.spec.mjs` ::
`the cases page opens a transient viewer session`）只断言**新** viewer 的 create
选项是 `cwd`、没有 `workspaceId`；它没有建模“workspace 里已经存在一个旧 blank
member”，也没有覆盖 `sessions.create({ sessionId })` 的复用分支。`host-workspace`
覆盖了 bind/view/owner，但没有覆盖“prior blank view binding 必须被退役”。

J12 这条入口检查在 `case-view-transient` 的 Delivery Record 里被显式记为
`未执行的检查: J12 page observation`，所以修复只证明了“不再产生新成员”，没有证明
“已有成员不会继续劫持新会话”。这是入口组合面的空洞，不是单函数断言缺失。

## 修复编组

- 编组: solo
- 共同契约: a blank session that only carries a read-only view binding must not survive as a reusable workspace blank; the run owner's blank session must.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.mjs` :: `enterSession view retires a prior blank viewer and leaves the owner session`
- 该用例覆盖：同 run 的旧 viewer、另一个 run 的旧 viewer、两个 run 的 owner 草案、turn/用户消息、非成员、请求会话
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `the cases page offers prior blank workspace members for retirement`
- 必须保持绿色：`tests/lib/host/host-workspace.spec.mjs` 的 bind/view/owner/legacy 用例；
  `tests/contracts/cockpit-client.spec.mjs` 的 transient viewer 用例；`client-modules` 的
  bundle 新鲜度守卫。
- 退役是 best-effort：read-only 绑定先完成；2 s 总预算、500 ms 单次读取；失败/超时/缺失
  registry/sessionQuery 都只跳过候选，不改变 `{ run }` 结果。
- 真实入口：在 `runtime/e2e-operator/project` 上，J10 打开 `case-rich` 后，三个 pre-fix
  viewer（`session-6243c8a1…`、`session-07535377…`、`session-394a07db…`）被写入
  `workspace.json` 的 `archivedSessionIds`，不再进入 DSH 的 blank 复用集合；
  `case-rich/state.json` 的 `session_id` 不变。
- 未执行：J12 的页面断言。当前页面把「新会话」渲染成 `aria-label="新建会话"` 且文本含
  快捷键的按钮，probe 的 `clickExact('新会话')` 点不到；改成 aria/前缀匹配后，按钮打开
  的是会话命令入口，不是直接建会话。probe 需要单独改成驱动该入口，不能把 J12 的 FAIL
  当作本修复的判据（见 Delivery Record 的未执行项）。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="enterSession view retires a prior blank viewer" tests/lib/host/host-workspace.spec.mjs` -> `not ok 1`：`a blank view binding to any run in the workspace is retired; the owner drafts are not`，actual `[]`，expected `['session-stale-0002', 'session-other-0006']`（修复前 enter 不接收 candidates）
- 后绿: 同一命令 -> pass（host-workspace 14/14）
- 变异: `pnpm backlog:prove-red BUG-223-stale-blank-viewer-reuse`（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index ec481dda..a017b45a 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -29,7 +29,6 @@ var ID = 'dsh-bizsim-pack';
     var NS = 'bizsim';
     var POLL_MS = 2000;
     var MAX_CASE_PATHS = 50;
-    var MAX_VIEW_CANDIDATES = 200;
     var MAX_NEW_BP_BYTES = 1024 * 1024;
 
 // The zh dictionary: every key is bilingual; cockpit-client.spec.mjs checks parity.
@@ -2369,21 +2368,23 @@ function CaseCard(props) {
 
 // Client module: surfaces/actions.js.
 
-
 function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
       if (!sessions || typeof sessions.create !== 'function') {
         return Promise.reject(new Error('sessions.create is unavailable'));
       }
       var mode = options && options.view ? 'view' : 'bind';
-      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
-      var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
-        ? workspaces.list.getSnapshot()
-        : null;
-      var match = listed && Array.isArray(listed.items)
-        ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
-        : null;
-      var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
+      var workspacePath = options && options.workspacePath;
+      if (!workspacePath) {
+        var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
+        var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
+          ? workspaces.list.getSnapshot()
+          : null;
+        var match = listed && Array.isArray(listed.items)
+          ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
+          : null;
+        if (match && match.path) workspacePath = match.path;
+      }
       var request = workspacePath
         ? { cwd: workspacePath, agentPreset: 'lead' }
         : { workspaceId: workspaceId, agentPreset: 'lead' };
@@ -2397,43 +2398,16 @@ function openCase(ctx, workspaceId, runPath, options) {
           // among runs. A case owned by another session opens in view mode:
           // the working directory changes, the owner does not.
           if (!runPath) return sessionId;
-          var body = { sessionId: sessionId, run: runPath, mode: mode };
-          if (mode === 'view') {
-            // The same predicate DSH's blank reuse reads: an unarchived member
-            // of this workspace with this project cwd and no turn. The host
-            // re-reads each one and retires only a prior blank view binding, so
-            // a viewer from before this flow cannot hijack "New session" again.
-            body.candidates = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath);
-          }
           return fetch('/bizsim/session/enter', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
-            body: JSON.stringify(body),
+            body: JSON.stringify({ sessionId: sessionId, run: runPath, mode: mode }),
             cache: 'no-store',
           }).then(function (response) {
-            if (!response.ok) {
-              return response.json().then(function (body) {
-                throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
-              });
-            }
-            // The host archived these to stop blank reuse; the client's own
-            // workspace store still holds the old archive set, and DSH's reuse
-            // predicate reads that store. Re-issue the idempotent archive
-            // through the client controller so the next "New session" sees it.
+            if (response.ok) return sessionId;
             return response.json().then(function (body) {
-              var retired = body && Array.isArray(body.retired) ? body.retired : [];
-              if (retired.length === 0 || !workspaces || typeof workspaces.archiveSession !== 'function') return sessionId;
-              return Promise.all(retired.map(function (id) {
-                try {
-                  return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
-                    console.warn('bizsim: retired viewer archive sync failed', error);
-                  });
-                } catch (error) {
-                  console.warn('bizsim: retired viewer archive sync failed', error);
-                  return Promise.resolve();
-                }
-              })).then(function () { return sessionId; });
-            }, function () { return sessionId; });
+              throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
+            });
           });
         })
         .then(function (sessionId) {
@@ -2446,40 +2420,6 @@ function openCase(ctx, workspaceId, runPath, options) {
         });
     }
 
-    /**
-     * The workspace members DSH's blank reuse would select: listed, unarchived,
-     * blank, and still on the project cwd. A member whose cached effective
-     * directory is this run goes first, because DSH picks the first match in
-     * list order and a bounded list must not drop the one it would reuse; the
-     * rest stay as a fallback for a session whose cached projection is missing.
-     * A missing list is a no-op, never an error.
-     */
-    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath) {
-      try {
-        if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return [];
-        var snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
-          ? sessions.list.getSnapshot()
-          : null;
-        if (!snapshot || !snapshot.byId) return [];
-        var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
-        var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
-        var matches = [];
-        var rest = [];
-        for (var i = 0; i < ids.length; i += 1) {
-          var id = ids[i];
-          if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0) continue;
-          var summary = snapshot.byId[id];
-          if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
-          var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
-          if (workingDirectory === runPath) matches.push(id);
-          else rest.push(id);
-        }
-        return matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES);
-      } catch (_error) {
-        return [];
-      }
-    }
-
     /**
      * First-run onboarding: reuse DSH's directory picker and register the
      * project as a workspace (idempotent). It does not create a session or a
diff --git b/packages/bizsim-pack/src/client/constants.mjs a/packages/bizsim-pack/src/client/constants.mjs
index 037e0fba..2e46f65b 100644
--- b/packages/bizsim-pack/src/client/constants.mjs
+++ a/packages/bizsim-pack/src/client/constants.mjs
@@ -16,5 +16,4 @@ export var ID = 'dsh-bizsim-pack';
     export var NS = 'bizsim';
     export var POLL_MS = 2000;
     export var MAX_CASE_PATHS = 50;
-    export var MAX_VIEW_CANDIDATES = 200;
     export var MAX_NEW_BP_BYTES = 1024 * 1024;
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index 2a563000..81d1bf99 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -1,21 +1,22 @@
 // Client module: surfaces/actions.js.
 
-import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
-
 export function openCase(ctx, workspaceId, runPath, options) {
       var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
       if (!sessions || typeof sessions.create !== 'function') {
         return Promise.reject(new Error('sessions.create is unavailable'));
       }
       var mode = options && options.view ? 'view' : 'bind';
-      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
-      var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
-        ? workspaces.list.getSnapshot()
-        : null;
-      var match = listed && Array.isArray(listed.items)
-        ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
-        : null;
-      var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
+      var workspacePath = options && options.workspacePath;
+      if (!workspacePath) {
+        var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
+        var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
+          ? workspaces.list.getSnapshot()
+          : null;
+        var match = listed && Array.isArray(listed.items)
+          ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
+          : null;
+        if (match && match.path) workspacePath = match.path;
+      }
       var request = workspacePath
         ? { cwd: workspacePath, agentPreset: 'lead' }
         : { workspaceId: workspaceId, agentPreset: 'lead' };
@@ -29,43 +30,16 @@ export function openCase(ctx, workspaceId, runPath, options) {
           // among runs. A case owned by another session opens in view mode:
           // the working directory changes, the owner does not.
           if (!runPath) return sessionId;
-          var body = { sessionId: sessionId, run: runPath, mode: mode };
-          if (mode === 'view') {
-            // The same predicate DSH's blank reuse reads: an unarchived member
-            // of this workspace with this project cwd and no turn. The host
-            // re-reads each one and retires only a prior blank view binding, so
-            // a viewer from before this flow cannot hijack "New session" again.
-            body.candidates = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath);
-          }
           return fetch('/bizsim/session/enter', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
-            body: JSON.stringify(body),
+            body: JSON.stringify({ sessionId: sessionId, run: runPath, mode: mode }),
             cache: 'no-store',
           }).then(function (response) {
-            if (!response.ok) {
-              return response.json().then(function (body) {
-                throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
-              });
-            }
-            // The host archived these to stop blank reuse; the client's own
-            // workspace store still holds the old archive set, and DSH's reuse
-            // predicate reads that store. Re-issue the idempotent archive
-            // through the client controller so the next "New session" sees it.
+            if (response.ok) return sessionId;
             return response.json().then(function (body) {
-              var retired = body && Array.isArray(body.retired) ? body.retired : [];
-              if (retired.length === 0 || !workspaces || typeof workspaces.archiveSession !== 'function') return sessionId;
-              return Promise.all(retired.map(function (id) {
-                try {
-                  return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
-                    console.warn('bizsim: retired viewer archive sync failed', error);
-                  });
-                } catch (error) {
-                  console.warn('bizsim: retired viewer archive sync failed', error);
-                  return Promise.resolve();
-                }
-              })).then(function () { return sessionId; });
-            }, function () { return sessionId; });
+              throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
+            });
           });
         })
         .then(function (sessionId) {
@@ -78,40 +52,6 @@ export function openCase(ctx, workspaceId, runPath, options) {
         });
     }
 
-    /**
-     * The workspace members DSH's blank reuse would select: listed, unarchived,
-     * blank, and still on the project cwd. A member whose cached effective
-     * directory is this run goes first, because DSH picks the first match in
-     * list order and a bounded list must not drop the one it would reuse; the
-     * rest stay as a fallback for a session whose cached projection is missing.
-     * A missing list is a no-op, never an error.
-     */
-    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath) {
-      try {
-        if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return [];
-        var snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
-          ? sessions.list.getSnapshot()
-          : null;
-        if (!snapshot || !snapshot.byId) return [];
-        var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
-        var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
-        var matches = [];
-        var rest = [];
-        for (var i = 0; i < ids.length; i += 1) {
-          var id = ids[i];
-          if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0) continue;
-          var summary = snapshot.byId[id];
-          if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
-          var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
-          if (workingDirectory === runPath) matches.push(id);
-          else rest.push(id);
-        }
-        return matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES);
-      } catch (_error) {
-        return [];
-      }
-    }
-
     /**
      * First-run onboarding: reuse DSH's directory picker and register the
      * project as a workspace (idempotent). It does not create a session or a
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index fc173074..0a6bdcbe 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -355,12 +355,7 @@ function sessionEnterRoute(ctx) {
       send(res, 400, { error: 'expected a JSON object' });
       return;
     }
-    const result = await enterSession(ctx, {
-      sessionId: payload.sessionId,
-      run: payload.run,
-      mode: payload.mode,
-      candidates: payload.candidates,
-    });
+    const result = await enterSession(ctx, { sessionId: payload.sessionId, run: payload.run, mode: payload.mode });
     send(res, result.error ? 400 : 200, result);
   };
 }
diff --git b/packages/bizsim-pack/src/host/workspace.mjs a/packages/bizsim-pack/src/host/workspace.mjs
index 365f007e..3fcaabfa 100644
--- b/packages/bizsim-pack/src/host/workspace.mjs
+++ a/packages/bizsim-pack/src/host/workspace.mjs
@@ -115,119 +115,14 @@ export function sessionOwnerOf(run) {
   return typeof state.session_id === 'string' && state.session_id !== '' ? state.session_id : null;
 }
 
-/** Bound the read-only retirement work one enter request can request. */
-const MAX_VIEW_CANDIDATES = 200;
-/** One candidate read must not stall the read-only open. */
-const RETIRE_READ_TIMEOUT_MS = 500;
-/** Total retirement budget; the view binds even when candidates remain. */
-const RETIRE_BUDGET_MS = 2000;
-
-/** A host service by name, or null; a missing host seam is not an error here. */
-function hostService(ctx, name) {
-  try {
-    return ctx?.get?.(name) ?? null;
-  } catch {
-    return null;
-  }
-}
-
-/** Canonical absolute path, or null when the value is not a usable path. */
-function canonicalOrNull(value) {
-  try {
-    return typeof value === 'string' && value !== '' ? canonicalPath(value) : null;
-  } catch {
-    return null;
-  }
-}
-
-/**
- * Retire blank workspace members that only carry a read-only binding to a run.
- *
- * DSH's blank reuse selects a workspace member by `blank && header.cwd ===
- * workspace`; it never turns `blank` off, so a viewer created by the old
- * Cases flow would be reused forever. The client names the members it believes
- * are blank; this host side re-reads each candidate's log and archives only one
- * that is still blank and still carries a view binding under this workspace's
- * run set. The bound run's owner (a new-case draft), a session with a turn or a
- * user message, and any session outside the run set stay untouched. The cleanup
- * covers every run in the workspace, not only the case being opened, because
- * DSH's reuse predicate ignores the effective directory.
- * @param {any} ctx
- * @param {{ workspace?: string, keep?: string|null, candidates?: string[] }} [options]
- * @returns {Promise<string[]>} archived session ids, in candidate order.
- */
-export async function retirePriorViewers(ctx, { workspace, keep = null, candidates = [] } = {}) {
-  const ids = [...new Set((Array.isArray(candidates) ? candidates : [])
-    .filter((id) => typeof id === 'string' && id !== '' && id !== keep))]
-    .slice(0, MAX_VIEW_CANDIDATES);
-  if (ids.length === 0) return [];
-  const workspacePath = canonicalOrNull(workspace);
-  if (!workspacePath) return [];
-  const registry = hostService(ctx, 'workspaceRegistry');
-  if (!registry || typeof registry.list !== 'function' || typeof registry.archiveSession !== 'function') return [];
-  let entity = null;
-  try {
-    entity = (registry.list() ?? []).find((item) => canonicalOrNull(item?.path) === workspacePath) ?? null;
-  } catch {
-    return [];
-  }
-  if (!entity || !Array.isArray(entity.sessionIds)) return [];
-  const query = hostService(ctx, 'sessionQuery');
-  if (!query || typeof query.observeSession !== 'function') return [];
-  const retired = [];
-  const deadline = Date.now() + RETIRE_BUDGET_MS;
-  for (const id of ids) {
-    if (Date.now() >= deadline) break;
-    if (!entity.sessionIds.includes(id)) continue;
-    let observed;
-    try {
-      observed = await query.observeSession(id, { signal: AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS) });
-    } catch {
-      continue;
-    }
-    try {
-      const header = observed?.header ?? observed?.session ?? null;
-      if (!header || canonicalOrNull(header.cwd) !== workspacePath) continue;
-      const events = Array.isArray(observed?.events) ? observed.events : [];
-      if (events.some((event) => event.type === 'turn/start')) continue;
-      if (events.some((event) => event.type === 'user/message' && event.data?.source?.kind === 'user')) continue;
-      const change = events.findLast((event) => event.type === 'working-directory/change');
-      const bound = canonicalOrNull(change?.data?.cwd);
-      if (!bound || !isRunDir(bound) || !runInsideWorkspace(bound, workspacePath)) continue;
-      let owner;
-      try {
-        owner = sessionOwnerOf(bound);
-      } catch {
-        continue;
-      }
-      if (owner === id) continue;
-      try {
-        await registry.archiveSession(id);
-        retired.push(id);
-      } catch {
-        // Best-effort: a failed archive must not make the read-only view fail.
-      }
-    } finally {
-      try {
-        observed?.[Symbol.dispose]?.();
-      } catch {
-        // A lease that already closed is still a finished read.
-      }
-    }
-  }
-  return retired;
-}
-
 /**
  * Bind one live session to a run, or (mode `view`) point its working directory
- * at the run without claiming ownership. A view request also retires the blank
- * workspace members it offered, so an old read-only viewer cannot stay reusable.
- * Returns `{ run, retired }` or `{ error }`; it never throws, because a binding
- * failure must leave the session usable.
+ * at the run without claiming ownership. Returns `{ run }` or `{ error }`; it
+ * never throws, because a binding failure must leave the session usable.
  * @param {any} ctx
- * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view', candidates?: string[] }} [options]
+ * @param {{ sessionId?: string, run?: string, mode?: 'bind'|'view' }} [options]
  */
-export async function enterSession(ctx, { sessionId, run, mode = 'bind', candidates = [] } = {}) {
+export async function enterSession(ctx, { sessionId, run, mode = 'bind' } = {}) {
   if (typeof sessionId !== 'string' || sessionId === '') return { error: 'sessionId is required' };
   if (typeof run !== 'string' || run === '') return { error: 'run is required' };
   if (!['bind', 'view'].includes(mode)) return { error: `mode must be bind|view (got ${mode})` };
@@ -253,19 +148,9 @@ export async function enterSession(ctx, { sessionId, run, mode = 'bind', candida
   }
   const service = ctx?.get?.('workingDirectory');
   if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' };
-  let bound;
   try {
-    bound = await service.set(agent, run);
+    return { run: await service.set(agent, run) };
   } catch (error) {
     return { error: `could not bind ${run}: ${error?.message ?? error}` };
   }
-  let retired = [];
-  if (mode === 'view') {
-    try {
-      retired = await retirePriorViewers(ctx, { workspace, keep: sessionId, candidates });
-    } catch {
-      retired = [];
-    }
-  }
-  return { run: bound, retired };
 }
````

## 修复关联

- fix change: `retire-stale-viewers`
- 代码: `packages/bizsim-pack/src/host/workspace.mjs`（`enterSession` 的 view 退役路径）、
  `packages/bizsim-pack/src/client/surfaces/actions.mjs`（Cases open 提交 blank 成员候选）、
  `packages/bizsim-pack/src/client/client.js`（生成物）
- 测试: `tests/lib/host/host-workspace.spec.mjs`、`tests/contracts/cockpit-client.spec.mjs`
- 合同: `openspec/specs/cockpit/spec.md`（transient viewer 要求）
- 扫过但不改：`createNewCase` 的 bind 路径（新案件 owner 会话必须可复用）；`brief.mjs`
  与 `registration.mjs` 的 view 调用（不创建 viewer，没有可退役的历史绑定）；DSH 的
  blank 复用谓词本身（vendor 只读，上游语义另见 `issues/2026-11-22-dsh-blank-session-reuse`）。
