---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-viewer-lifecycle-and-tab-isolation
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:697988f6-4734-4caf-afc1-e551f09b4b81
review_note: backlog:prove-red BUG-557 RED then GREEN; reviewed by subagent:697988f6-4734-4caf-afc1-e551f09b4b81 PASS
---

# BUG-557: installViewerReuseGuard 卸载时因 Cordis Proxy 阴影方法身份不等无法还原 openWorkspace，重复挂载叠层泄漏

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client plugin activates safely on strict Cordis contexts and cleans up on dispose"）要求客户端插件在 fiber `dispose()` / HMR 重载时彻底清理全部副作用，不得残留旧闭包或重复包装宿主服务。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/actions.mjs:150-171` 与真实 `vendor/dsh` `UiWorkspaceService` / Cordis 源码）：
  - `wrapUiWorkspace` 把 `uiWorkspace.openWorkspace` 替换为 `wrappedOpenWorkspace`，卸载清理时执行：
    `if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) { uiWorkspace.openWorkspace = originalOpenWorkspace; } delete uiWorkspace.__bizsimViewerGuard;`
  - 但在真实 DSH 中，`UiWorkspaceService` 继承 Cordis `Service`（`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts:153`）。经 Cordis Proxy 读取函数属性时（`vendor/dsh/node_modules/.pnpm/node_modules/@deepseek-ai/cordis/lib/types/utils.js:183-186`），**每次属性读取都会新生成一个 `createShadowMethod` Proxy 包装器**。
  - 因此 `uiWorkspace.openWorkspace === wrappedOpenWorkspace` **恒为 `false`**！插件卸载/HMR 时 `__bizsimViewerGuard` 标记被删除，但 `openWorkspace` 从未被还原；下次挂载时再次叠加一层包装，旧闭包永久泄漏且每次打开工作区/新建会话都会重复并发调用多次 `POST /bizsim/session/enter`（`mode: 'retire'`）。

## 根因

- **Trigger**：客户端插件 fiber 执行 `dispose()` 并重新 `apply(ctx)`（如 HMR、插件重载、profile 切换或整端测试中的 dispose/remount）。
- **Mechanism**：`surfaces/actions.mjs`（`wrapUiWorkspace`）在 Cordis `Service` Proxy 上直接用引用相等 `uiWorkspace.openWorkspace === wrappedOpenWorkspace` 判断当前方法是否仍为自己安装的包装器，忽视了 Cordis `createShadowMethod` 每次属性访问返回不同代理引用的特性，导致还原分支永远不执行，而守卫标记 `__bizsimViewerGuard` 却被删除。
- **Boundary**：正常首次挂载时的新建会话退场只读查看器逻辑必须保持工作；若其他插件确实覆写了 `openWorkspace`，应避免破坏其链式调用。
- **Falsifier**：在真实 Cordis `Service` Proxy（`TestClient`）上执行 `apply(ctx)` → `dispose()` → `apply(ctx)` 后触发一次 `uiWorkspace.openWorkspace(...)`：修复前 `retireWorkspaceViewers` 被调用 2 次且 `dispose()` 后原函数未恢复；修复后 `dispose()` 干净恢复 `openWorkspace` 且重新挂载只调用 1 次。

## 复现

1. 在 `tests/contracts/dsh-whole-client.vitest.ts` 的真实 Cordis `TestClient` 环境中（`uiWorkspace` 为 `UiWorkspaceService` Proxy），挂载 BizSim 客户端 → `dispose()` → 再次挂载。
2. 观察 `uiWorkspace.openWorkspace === wrappedOpenWorkspace` 为 `false`，`dispose()` 未恢复原函数；重挂后调用一次 `openWorkspace` 触发重复的 `POST /bizsim/session/enter` retire 请求。

## 本该红的检查

- **断言缺口**：`tests/contracts/dsh-whole-client.vitest.ts` 虽然测了 `dispose()` + remount，但未在 remount 后调用 `uiWorkspace.openWorkspace(...)` 断言 `POST /bizsim/session/enter` 调用次数为 1（而非随重载次数线性叠加）。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md`（Client plugin activates safely on strict Cordis contexts and cleans up on dispose + Case session binding, viewer retirement, and new-case entry stay isolated；`openspec/rejected/cockpit.md` checked: none）
- 同组: `BUG-563`
- 说明: 同属于 `surfaces/actions.mjs` 客户端只读查看器生命周期守卫（`installViewerReuseGuard` / `wrapUiWorkspace` + `blankWorkspaceMembers`）的 `viewer-lifecycle-and-tab-isolation` 修复簇。

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: BUG-557: installViewerReuseGuard disposes cleanly across Cordis-style shadow method Proxies and does not double-wrap on remount

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-557: installViewerReuseGuard disposes cleanly across Cordis-style shadow method Proxies and does not double-wrap on remount" tests/contracts/cockpit-cases-client.spec.mjs` -> `AssertionError: disposed plugin must not run viewer retirement guard (1 !== 0)`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -154,47 +154,25 @@ function retireWorkspaceViewers(ctx, workspaceId) {
 
 function wrapUiWorkspace(ctx, uiWorkspace) {
   if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
-  var state = uiWorkspace.__bizsimViewerGuard;
-  if (state && typeof state === 'object' && state.active) return function () {};
   var untrack = trackTabMainView(ctx);
-  if (state && typeof state === 'object') {
-    state.active = true;
-    state.ctx = ctx;
-    return function () {
-      untrack();
-      if (uiWorkspace.__bizsimViewerGuard !== state) return;
-      state.active = false;
-      state.ctx = null;
-    };
-  }
-  var hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, 'openWorkspace');
+  if (uiWorkspace.__bizsimViewerGuard) return function () {};
   var originalOpenWorkspace = uiWorkspace.openWorkspace;
-  state = { active: true, ctx: ctx };
   var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
-    if (!state.active || !state.ctx) {
-      return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
-    }
-    return retireWorkspaceViewers(state.ctx, workspaceId)
+    return retireWorkspaceViewers(ctx, workspaceId)
       .catch(function (error) {
         console.warn('bizsim: viewer retire before new session failed', error);
       })
       .then(function () {
         return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
       });
   };
   uiWorkspace.openWorkspace = wrappedOpenWorkspace;
-  uiWorkspace.__bizsimViewerGuard = state;
+  uiWorkspace.__bizsimViewerGuard = wrappedOpenWorkspace;
   return function () {
     untrack();
-    if (uiWorkspace.__bizsimViewerGuard !== state) return;
-    state.active = false;
-    state.ctx = null;
-    if (!hadOwn) {
-      delete uiWorkspace.openWorkspace;
-      delete uiWorkspace.__bizsimViewerGuard;
-    } else if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
+    if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
       uiWorkspace.openWorkspace = originalOpenWorkspace;
-      delete uiWorkspace.__bizsimViewerGuard;
     }
+    delete uiWorkspace.__bizsimViewerGuard;
   };
 }
```
- 后绿: `tests/contracts/cockpit-cases-client.spec.mjs` 17/17 pass; `pnpm test:client:whole` 3/3 pass
- 变异: `pnpm backlog:prove-red BUG-557-viewer-reuse-guard-proxy-identity-leak-on-dispose`

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts`
