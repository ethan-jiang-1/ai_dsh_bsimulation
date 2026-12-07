---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-viewer-host-link-and-session-isolation
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-632: openCase leaks unarchived orphan blank session when session/enter fails or a newer openCase supersedes it

## 症状

在「案件」（Cases Hub）触发 `openCase` 打开未关联或已失效会话的案件时：
1. `sessions.create` 先创建一个新空白会话，若随后的 `POST /bizsim/session/enter` 返回非 2xx 错误或网络异常，`openCase` 直接抛错退出，却未归档刚刚新建的空白会话；
2. 若用户连续快速点击两个案件导致第二次 `openCase` 覆盖第一次（`myGen !== openGeneration`），第一次创建好的新空白会话仅返回 `null` / `{ superseded: true }`，永久泄漏成未归档的孤儿空白会话。

违反 `openspec/specs/cockpit/ui/spec.md`「Case session binding, viewer retirement, and new-case entry stay isolated」（retire transient blank viewers cleanly without leaking orphans）。

## 根因

- Trigger：`openCase` 创建新会话后，`POST /bizsim/session/enter` 失败，或在 `sessions.create` / `postSessionEnter` 异步等待期间发起第二次 `openCase`。
- Mechanism：`packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`）在 `myGen !== openGeneration` 时直接 `return null` / `{ superseded: true }`，在 `postSessionEnter` 失败或 reject 分支也只抛 `readHttpError(response)`，从未对本次新创建的 `sessionId` 调用 `syncRetiredSessions(workspaces, [sessionId])`。
- Owner：`packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`）。
- Boundary：复用已存活非空关联会话（`linkedId` 分支）被取代时，绝不能归档原有活跃会话；正常未被取代且成功 `enter` 的新查看器保持活跃不被归档。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 在 `Cases` 点击打开案件 A，模拟 `POST /bizsim/session/enter` 返回 HTTP 500，检查 `workspaces.archiveSession` 从未被调用以清理刚刚新建的空白会话；
2. 连续发起 `openCase`（案件 A 的 `sessions.create` 延迟 resolve）与 `openCase`（案件 B），待两个 Promise 完成后检查案件 A 创建的空白会话未调用 `archiveSession`。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 仅覆盖了先后顺序成功打开两次查看器的回收，未测试 `postSessionEnter` 失败或并发 `openCase` 被覆盖后的孤儿会话清理（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 宿主与客户端的案件会话关联、休眠恢复读取及只读查看器生命周期必须严格隔离，只读查看器永不篡改案件归属或泄漏孤儿会话
- 同组: BUG-630, BUG-631

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: openCase archives newly created blank session when enter fails or a newer openCase supersedes it
- Boundary：复用活会话被覆盖不归档原会话；成功打开不被覆盖时保留当前查看器会话。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "openCase archives newly created blank session" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (`expected [] to include 'session-new-1'`)
- 后绿: 同一命令 -> pass (`30/30`)
- 变异: `pnpm backlog:prove-red BUG-632-open-case-leaks-orphan-blank-session-on-enter-error-or-supersede`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -137,20 +137,12 @@
       var request = resolvedWorkspaceId
         ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
         : { cwd: workspacePath, agentPreset: 'lead' };
-      var createdSessionId = null;
-      var archiveAbandonedSession = function (sid) {
-        if (!sid) return Promise.resolve();
-        return syncRetiredSessions(workspaces, [sid]);
-      };
       return Promise.resolve()
         .then(function () {
           return sessions.create(request);
         })
         .then(function (sessionId) {
-          createdSessionId = sessionId;
-          if (myGen !== openGeneration) {
-            return archiveAbandonedSession(sessionId).then(function () { return null; });
-          }
+          if (myGen !== openGeneration) return null;
           // Point the session at its run before opening, so the host resolves
           // the projection from the working directory rather than guessing
           // among runs. A case owned by another session opens in view mode:
@@ -164,9 +156,7 @@
           }
           return postSessionEnter(body).then(function (response) {
             if (!response.ok) {
-              return archiveAbandonedSession(sessionId).then(function () {
-                return readHttpError(response);
-              });
+              return readHttpError(response);
             }
             if (mode === 'view') {
               markViewSession(sessionId, true);
@@ -179,20 +169,10 @@
             return response.json().then(function (body) {
               return syncRetiredSessions(workspaces, body && body.retired).then(function () { return sessionId; });
             }, function () { return sessionId; });
-          }, function (error) {
-            return archiveAbandonedSession(sessionId).then(function () {
-              throw error;
-            });
           });
         })
         .then(function (sessionId) {
-          if (!sessionId || myGen !== openGeneration) {
-            if (createdSessionId && sessionId === createdSessionId && myGen !== openGeneration) {
-              markViewSession(createdSessionId, false);
-              return archiveAbandonedSession(createdSessionId).then(function () { return { superseded: true }; });
-            }
-            return { superseded: true };
-          }
+          if (!sessionId || myGen !== openGeneration) return { superseded: true };
           return activateCaseSession(ctx, sessionId, runPath, options);
         });
     }
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
