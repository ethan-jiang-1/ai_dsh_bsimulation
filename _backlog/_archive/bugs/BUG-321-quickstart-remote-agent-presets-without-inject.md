---
status: 已修
opened: 2026-11-29
severity: P1
fix: quickstart-remote-agent-presets-inject
review: agent
reviewed: 2026-11-29
reviewer: agent
review_note: backlog:prove-red BUG-321-quickstart-remote-agent-presets-without-inject RED then GREEN; pnpm test:client:whole zero SlotErrorBoundary
---

# BUG-321: QuickstartDock 读取 remote.agentPresets 触发 Cordis without inject 并崩溃进 SlotErrorBoundary

## 症状

在 66 插件真实 DSH Web + BizSim 整机装配（`pnpm test:client:whole`）中，挂载在 `conversation.input.dock` 槽位的 `<QuickstartDock>` 在首次渲染时抛出 `Error: cannot get property "remote.agentPresets" without inject` 并崩溃落入 `SlotErrorBoundary`，导致空白 Lead 会话的快速开始提示栏无法渲染；违反客户端零异常挂载与 `QuickstartDock` 在空白 Lead 会话可用契约（见 [dsh-whole-client.vitest.ts](../../tests/contracts/dsh-whole-client.vitest.ts) 与 `openspec/specs/cockpit/spec.md`）。

## 根因

- **机制**：在真实 Cordis 宿主装配下，[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) 中的 `resolveRemote` 调用 `ctx.get('remote')` 获取受 Cordis `inject` 守卫的代理对象并传给 `<QuickstartDock>`；[quickstart.mjs](../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs) 的 `readHostDefaultPreset` 直接读取嵌套属性 `remote.agentPresets` 时，Cordis 代理校验 `remote.agentPresets` 未在插件 `inject` 中声明而抛出 `Error: cannot get property "remote.agentPresets" without inject`。
- **Boundary**：未提供 `remote.agentPresets` 服务的最小宿主的降级路径（返回 `undefined`、静默跳过默认 preset 读取）以及 [cockpit-expert-onboarding.spec.mjs](../../tests/contracts/cockpit-expert-onboarding.spec.mjs) 中的 4 重隔离守卫不得退化。
- **证伪条件**：在 `QuickstartDock` 中改为通过 `ctx.get('remote.agentPresets')` 或显式可选 `inject` 解析并在 `pnpm test:client:whole` 中断言无 `SlotErrorBoundary` 崩溃，若报错消失则证实根因。

## 复现

```sh
source tools/dev/env.sh && pnpm test:client:whole
```

观察 stderr 输出：
`slot entry crashed in 'conversation.input.dock': Error: cannot get property "remote.agentPresets" without inject`（指向 `readHostDefaultPreset` / `QuickstartDock`）。

## 本该红的检查

- **漏掉的检查面**：执行面 / 宿主集成面。此前 12 个 `hooksRuntime` 客户端测试套件均使用手写纯 JS 对象作为 `ctx` stub，未经过真实 Cordis 的 `inject` 代理访问守卫，也没有装配 66 个 DSH Web 插件；接入真实 `TestClient.start` 整机测试（`tests/contracts/dsh-whole-client.vitest.ts`）后立即暴露此缺陷。

## 修复编组

- 编组: solo
- 共同契约: none: one Cordis associated sub-service (`remote.*`) inject contract across `registration.mjs` and `enhancements.mjs`
- 同组: none

## 修好判据

- `<QuickstartDock>`（`registration.mjs` / `quickstart.mjs`）与 `mountEnhancements`（`enhancements.mjs`）通过符合 Cordis `inject` 语义的方式安全读取可选 `remote.agentPresets` 与 `remote.workspaceFiles`，在真实 66 插件宿主与最小无 `remote` 宿主下均不抛 `without inject`；
- `pnpm test:client:whole` 挂载与重挂载全程零 `SlotErrorBoundary` / 零 `without inject` 崩溃，且 `pnpm verify` 与 `pnpm test:coverage` 全绿。
- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="QuickstartDock and mountEnhancements respect Cordis inject proxy guards for remote.agentPresets and remote.workspaceFiles" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `Got unwanted exception. Actual message: "cannot get property "remote.agentPresets" without inject"`（同期 `pnpm test:client:whole` 失败于 `expect(slotCrashes).toEqual([])`，捕获 `slot entry crashed in 'conversation.input.dock': cannot get property "remote.agentPresets" without inject`）
- 后绿: 同一命令 -> pass（`tests 1, pass 1, fail 0`；`pnpm test:client:whole` -> `1 passed` 且零 `SlotErrorBoundary` 崩溃）
- 变异: `pnpm backlog:prove-red BUG-321-quickstart-remote-agent-presets-without-inject`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/enhancements.mjs b/packages/bizsim-pack/src/client/enhancements.mjs
--- a/packages/bizsim-pack/src/client/enhancements.mjs
+++ b/packages/bizsim-pack/src/client/enhancements.mjs
@@ -101,9 +101,8 @@ function registerCommands(ctx, commandUi, t) {
   };
 }
 
-function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
-  var wf = workspaceFiles || (remote && remote.workspaceFiles);
-  if (!remote || typeof remote.$stream !== 'function' || !wf || typeof wf.changes !== 'function') {
+function watchWorkspaceFiles(ctx, scope, remote) {
+  if (!remote || typeof remote.$stream !== 'function' || !remote.workspaceFiles || typeof remote.workspaceFiles.changes !== 'function') {
     return undefined;
   }
   var streamsByKey = {};
@@ -118,7 +117,7 @@ function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
     try {
       var stream = remote.$stream({
         name: 'bizsim:' + dir,
-        open: function (lifetime) { return wf.changes(sid, dir, lifetime); },
+        open: function (lifetime) { return remote.workspaceFiles.changes(sid, dir, lifetime); },
         ended: function () { return new Error('bizsim watch ended'); },
       });
       streamsByKey[key] = stream;
@@ -220,39 +219,21 @@ export function mountEnhancements(ctx, t) {
 
   try {
     ctx.inject(['remote'], function (scope) {
+      var remote = getService(scope, 'remote');
       if (typeof ctx.on !== 'function' && typeof scope.on === 'function') {
         scope.effect(function () {
           return scope.on('connection/reset', function () { refreshAllProjections(); });
         }, 'bizsim: remote connection reset');
       }
-    });
-  } catch (err) {
-    warnOptional('remote', err);
-  }
-
-  try {
-    ctx.inject(['remote.agentPresets'], function (scope) {
-      var agentPresets = getService(scope, 'remote.agentPresets');
-      if (agentPresets && typeof agentPresets.list === 'function') {
+      if (remote) {
         scope.effect(function () {
-          setOptionalRemote({ agentPresets: agentPresets });
+          setOptionalRemote(remote);
           return function () { setOptionalRemote(null); };
         }, 'bizsim: quickstart remote');
+        scope.effect(function () { return watchWorkspaceFiles(ctx, scope, remote); }, 'bizsim: remote workspaceFiles');
       }
     });
   } catch (err) {
-    warnOptional('remote.agentPresets', err);
-  }
-
-  try {
-    ctx.inject(['remote', 'remote.workspaceFiles'], function (scope) {
-      var remote = getService(scope, 'remote');
-      var workspaceFiles = getService(scope, 'remote.workspaceFiles');
-      if (remote) {
-        scope.effect(function () { return watchWorkspaceFiles(ctx, scope, remote, workspaceFiles); }, 'bizsim: remote workspaceFiles');
-      }
-    });
-  } catch (err) {
-    warnOptional('remote.workspaceFiles', err);
+    warnOptional('remote', err);
   }
 }
diff --git a/packages/bizsim-pack/src/client/registration.mjs b/packages/bizsim-pack/src/client/registration.mjs
--- a/packages/bizsim-pack/src/client/registration.mjs
+++ b/packages/bizsim-pack/src/client/registration.mjs
@@ -253,11 +253,7 @@ import { resetSettings } from './settings.mjs';
       }, 'bizsim: input dock');
       ctx.effect(function () {
         var resolveRemote = function () {
-          if (typeof ctx.get !== 'function') return undefined;
-          var agentPresets = ctx.get('remote.agentPresets');
-          return agentPresets && typeof agentPresets.list === 'function'
-            ? { agentPresets: agentPresets }
-            : undefined;
+          return typeof ctx.get === 'function' ? ctx.get('remote') : undefined;
         };
         return ctx.slots.inject('conversation.input.dock', function () {
           return ctx.slots.register({
```

## 修复关联

- fix change: `openspec/changes/archive/2026-11-29-quickstart-remote-agent-presets-inject`
- 落地文件: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/client/client.js`, `tests/helpers/client-hooks.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/test/suite-census.json`
- 同类清扫: 已全量扫描 `packages/bizsim-pack/src/client/` 全部 `remote.*` 与 `ctx.get(...)` 调用点，将同源的 `enhancements.mjs` 中 `remote.workspaceFiles` 与 `remote.agentPresets` 一并收口至显式 Cordis 子服务 `ctx.inject`。
