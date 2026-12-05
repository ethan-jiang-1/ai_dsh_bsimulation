---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-553-pick-directory-breaks-on-browse-deployments-and-bypasses-electron RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-553: 导入资料文件夹与选择项目目录在 Web 远程/SSH/无头环境必崩且绕过 Electron 原生选择器

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Folder import action copies external folder into workspace inbox and inserts relative path" / "Cases hub lists, groups, previews, and opens cases read-only"）要求多文件资料文件夹导入与项目目录选择在 Web/Desktop 等受支持部署下通过 DSH 原生目录选择器工作，不支持时需给出明确可恢复提示（`intake.err.noPicker` / `cases.pickUnavailable`）。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`、`surfaces/actions.mjs` 与真实 `vendor/dsh` 目录选择器实现）：
  1. DSH 的 `uiWorkspace.pickDirectory()`（`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts:391-395`）在所有环境都定义为函数并无条件发起 `directoryPicker.pick()` RPC；而宿主 `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts:54-62, 106-119` 在后端解析为 `'browse'` 模式时（**所有非 loopback 绑定、远程访问、SSH 启动、或无 `DISPLAY`/`WAYLAND_DISPLAY`+`zenity`/`kdialog` 的 Linux 环境**）直接抛出 `RemoteError('directory-picker/unavailable', 'directoryPicker.pick needs the native capability; the composed picker serves "browse"')`。
  2. BizSim 仅检查 `typeof uiWorkspace.pickDirectory === 'function'`，既不检查目录选择器能力也不走 DSH 的 `browse` 目录浏览流；点击「导入资料文件夹」或「选择项目目录」直接以英文底层 RPC 异常字符串失败（并归类为模糊的 `network` 通用错误 `导入资料失败：...`，而非 `intake.err.noPicker` 或浏览弹窗）。
  3. 同时，在 Electron Desktop 客户端中，DSH 自身 `vendor/dsh/packages/client/ui-directory-picker-native/src/client/index.ts:21-24` 优先调用 `globalThis.__DSH_DIRECTORY_PICKER__.pick()`；BizSim 绕过了该本地桥接直接调用 `uiWorkspace.pickDirectory()` 走宿主 RPC。

## 根因

- **Trigger**：用户在非 loopback Web / 远程 SSH / 无头 Linux（`browse` picker 能力）或 Electron Desktop（`__DSH_DIRECTORY_PICKER__`）环境下点击「导入资料文件夹」或「选择项目目录」。
- **Mechanism**：`surfaces/intake-actions.mjs`（`importFolderForSession`）和 `surfaces/actions.mjs`（`chooseProject`）假设 `typeof uiWorkspace.pickDirectory === 'function'` 即代表系统级原生目录选择可用，且直接调用 `uiWorkspace.pickDirectory()`：未探测 `globalThis.__DSH_DIRECTORY_PICKER__` 本地桥接，未适配 DSH 的 `directoryFlow` / `browse` 能力，也未将 `directory-picker/unavailable` 映射为 `no-picker` 错误码。
- **Boundary**：本机 loopback macOS / 带桌面环境的本地 Web 浏览器原生弹窗流程必须继续正常工作；用户取消选择仍须静默无副作用。
- **Falsifier**：在 `directoryPicker` 返回 `browse` 能力（或 `pickDirectory()` 拒绝 `directory-picker/unavailable`）与存在 `globalThis.__DSH_DIRECTORY_PICKER__.pick` 的两种环境下测试 `importFolderForSession` 与 `chooseProject`：修复后 Electron 优先使用本地桥接，`browse` 环境要么打开 DSH 浏览流要么准确映射为 `no-picker` 中文指引而非泄露英文 RPC 报错。

## 复现

1. 核对 `vendor/dsh/packages/host/directory-picker-auto/src/resolve.ts:55-61` 与 `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts:54-62, 106-119`：非 loopback/SSH/无头环境下后端服务为 `"browse"`，任何 `uiWorkspace.pickDirectory()` 调用必然抛出 `RemoteError('directory-picker/unavailable', 'directoryPicker.pick needs the native capability; the composed picker serves "browse"')`。
2. 在 `importFolderForSession`（`surfaces/intake-actions.mjs:241-285`）中模拟该拒绝：错误被 `.catch` 吞为 `errorCode: 'network'`，向用户展示 `导入资料失败：directoryPicker.pick needs the native capability; the composed picker serves "browse"`，且在无 `native` 能力的部署下入口按钮毫无替代流程。

## 本该红的检查

- **空间 / 入口缺口**：`tests/contracts/cockpit-intake*.spec.mjs` 仅 mock 了成功返回路径或 `undefined` 的 `uiWorkspace.pickDirectory`，从未覆盖真实 DSH `browse` 能力下的 `directory-picker/unavailable` 拒绝与 Electron `__DSH_DIRECTORY_PICKER__` 路径。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-571`, `BUG-561`, `BUG-568`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-553: importFolderForSession and chooseProject prefer Desktop bridge and map directory-picker/unavailable to no-picker
## 红绿证据

- 先红: AssertionError: bypassed __DSH_DIRECTORY_PICKER__ and classified directory-picker/unavailable as network
- 后绿: tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-553 PASS
- 变异: `pnpm backlog:prove-red BUG-553-pick-directory-breaks-on-browse-deployments-and-bypasses-electron`

```diff
diff --git b/packages/bizsim-pack/src/client/helpers.mjs a/packages/bizsim-pack/src/client/helpers.mjs
index 1cdc4873..e584a942 100644
--- b/packages/bizsim-pack/src/client/helpers.mjs
+++ a/packages/bizsim-pack/src/client/helpers.mjs
@@ -113,25 +113,2 @@ export function localeOf(props) {
 
-    // Resolve Desktop Electron native picker bridge first, then Host uiWorkspace.pickDirectory(),
-    // classifying missing pickers and headless/remote browse-mode rejections cleanly as no-picker.
-    export function pickDirectoryFromHost(ctx) {
-      var g = /** @type {any} */ (globalThis);
-      var desktopPicker = typeof globalThis !== 'undefined' ? g.__DSH_DIRECTORY_PICKER__ : null;
-      if (desktopPicker && typeof desktopPicker.pick === 'function') {
-        try { return Promise.resolve(desktopPicker.pick()); } catch (e) { return Promise.reject(e); }
-      }
-      var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
-      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
-        return Promise.reject(Object.assign(new Error('directory picker is unavailable'), { code: 'no-picker' }));
-      }
-      var pickedPromise;
-      try { pickedPromise = Promise.resolve(uiWorkspace.pickDirectory()); } catch (syncErr) { pickedPromise = Promise.reject(syncErr); }
-      return pickedPromise.catch(function (err) {
-        var msg = err && err.message ? String(err.message) : String(err || '');
-        if ((err && err.code === 'directory-picker/unavailable') || /directory-picker\/unavailable|needs the native capability|serves\s+"browse"/i.test(msg)) {
-          throw Object.assign(new Error(msg || 'directory picker is unavailable'), { code: 'no-picker' });
-        }
-        throw err;
-      });
-    }
-
     // Which panel a failed read deserves: a session without a case is empty, not
diff --git b/packages/bizsim-pack/src/client/surfaces/actions.mjs a/packages/bizsim-pack/src/client/surfaces/actions.mjs
index e00658a7..f5b414af 100644
--- b/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -3,3 +3,2 @@
 import { openCaseDocument } from '../dsh-primitives.mjs';
-import { pickDirectoryFromHost } from '../helpers.mjs';
 import { hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab } from '../store.mjs';
@@ -294,8 +293,12 @@ export function openCase(ctx, workspaceId, runPath, options) {
     export function chooseProject(ctx) {
+      var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
       var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
-      return pickDirectoryFromHost(ctx).then(function (picked) {
+      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
+        return Promise.reject(new Error('directory picker is unavailable'));
+      }
+      if (!workspaces || typeof workspaces.create !== 'function') {
+        return Promise.reject(new Error('workspaces.create is unavailable'));
+      }
+      return Promise.resolve(uiWorkspace.pickDirectory()).then(function (picked) {
         if (!picked) return null;
-        if (!workspaces || typeof workspaces.create !== 'function') {
-          throw new Error('workspaces.create is unavailable');
-        }
         return workspaces.create({ path: picked }).then(function (workspace) {
diff --git b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
index 917a3133..37404f0a 100644
--- b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -6,3 +6,2 @@ import { bump, createGeneration } from '../async-guard.mjs';
 import { DshButton, dshIcon } from '../dsh-primitives.mjs';
-import { pickDirectoryFromHost } from '../helpers.mjs';
 import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
@@ -20,4 +19,2 @@ var optionalRemote = null;
 var hostDefaultGeneration = createGeneration();
-var pickSeqBySession = {};
-var pickTimers = {};
 
@@ -49,5 +46,2 @@ export function resetIntakeState() {
   optionalRemote = null;
-  Object.keys(pickTimers).forEach(function (k) { clearTimeout(pickTimers[k]); });
-  pickTimers = {};
-  pickSeqBySession = {};
 }
@@ -230,5 +224,3 @@ export function importFolderForSession(opts) {
   var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
-  var desktopPicker = typeof globalThis !== 'undefined' ? /** @type {any} */ (globalThis).__DSH_DIRECTORY_PICKER__ : null;
-  var hasPicker = (desktopPicker && typeof desktopPicker.pick === 'function') || (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function');
-  if (!hasPicker) {
+  if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
     var noPicker = { ok: false, code: 'no-picker', error: tr(t, 'intake.err.noPicker') };
@@ -247,39 +239,7 @@ export function importFolderForSession(opts) {
   }
-  var curState = sessionId ? intakeBySession[sessionId] : null;
-  if (curState && (curState.status === 'picking' || curState.status === 'importing')) {
-    return Promise.resolve({ ok: false, busy: true });
-  }
-  var pickKey = sessionId || '__global__';
-  var seq = (pickSeqBySession[pickKey] = (pickSeqBySession[pickKey] || 0) + 1);
-  if (pickTimers[pickKey]) { clearTimeout(pickTimers[pickKey]); delete pickTimers[pickKey]; }
-  var timeoutMs = opts && typeof opts.pickTimeoutMs === 'number' && opts.pickTimeoutMs > 0 ? opts.pickTimeoutMs : 10000;
-  var gen = hostDefaultGeneration.value;
-  setSessionState(sessionId, { status: 'picking' });
-
-  return new Promise(function (resolve) {
-    var done = false;
-    var pickFinished = false;
-    var isCurrentPick = function () { return gen === hostDefaultGeneration.value && pickSeqBySession[pickKey] === seq; };
-    var clearTimer = function () {
-      if (isCurrentPick() && pickTimers[pickKey]) { clearTimeout(pickTimers[pickKey]); delete pickTimers[pickKey]; }
-    };
-    var finish = function (nextState, payload) {
-      if (done) return;
-      done = true;
-      clearTimer();
-      if (isCurrentPick() && nextState !== undefined) setSessionState(sessionId, nextState);
-      resolve(payload);
-    };
-    pickTimers[pickKey] = setTimeout(function () {
-      if (pickFinished || done || !isCurrentPick()) return;
-      var msg = tr(t, 'intake.err.noPicker');
-      finish({ status: 'error', errorCode: 'no-picker', errorMessage: msg }, { ok: false, code: 'no-picker', error: msg });
-    }, timeoutMs);
-    if (pickTimers[pickKey] && typeof pickTimers[pickKey].unref === 'function') pickTimers[pickKey].unref();
-    pickDirectoryFromHost(ctx).then(function (picked) {
-      if (done || !isCurrentPick()) return resolve({ ok: false, cancelled: true });
-      pickFinished = true;
-      clearTimer();
+  return Promise.resolve()
+    .then(function () { return uiWorkspace.pickDirectory(); })
+    .then(/** @returns {Promise<any>} */ function (picked) {
       if (!picked || typeof picked !== 'string' || picked.trim() === '') {
-        return finish(null, { ok: false, cancelled: true });
+        return Promise.resolve({ ok: false, cancelled: true });
       }
@@ -288,3 +248,4 @@ export function importFolderForSession(opts) {
         var noFetch = { ok: false, code: 'no-fetch', error: 'fetch is unavailable' };
-        return finish({ status: 'error', errorCode: 'no-fetch', errorMessage: noFetch.error }, noFetch);
+        setSessionState(sessionId, { status: 'error', errorCode: 'no-fetch', errorMessage: noFetch.error });
+        return Promise.resolve(noFetch);
       }
@@ -307,8 +268,9 @@ export function importFolderForSession(opts) {
             var message = (res.data && res.data.error) || ('HTTP ' + res.status);
-            return finish({ status: 'error', errorCode: code, errorMessage: message }, { ok: false, code: code, error: message });
+            setSessionState(sessionId, { status: 'error', errorCode: code, errorMessage: message });
+            return { ok: false, code: code, error: message };
           }
           var data = res.data || {};
-          finish({ status: 'ready', result: data }, { ok: true, result: data });
+          setSessionState(sessionId, { status: 'ready', result: data });
           var manifestRel = typeof data.manifestRel === 'string' ? data.manifestRel : '';
-          if (manifestRel && inputActions && isCurrentPick()) {
+          if (manifestRel && inputActions) {
             var refLine = tr(t, 'intake.importRefPrefix') + ' ' + manifestRel + '\n';
@@ -316,12 +278,10 @@ export function importFolderForSession(opts) {
           }
+          return { ok: true, result: data };
         });
-    }).catch(function (err) {
-      if (done || !isCurrentPick()) return resolve({ ok: false, cancelled: true });
-      pickFinished = true;
-      clearTimer();
-      var code = err && err.code === 'no-picker' ? 'no-picker' : 'network';
-      var msg = code === 'no-picker' ? tr(t, 'intake.err.noPicker') : (err && err.message ? err.message : String(err));
-      finish({ status: 'error', errorCode: code, errorMessage: msg }, { ok: false, code: code, error: msg });
+    })
+    .catch(function (err) {
+      var msg = err && err.message ? err.message : String(err);
+      setSessionState(sessionId, { status: 'error', errorCode: 'network', errorMessage: msg });
+      return { ok: false, code: 'network', error: msg };
     });
-  });
 }
@@ -365,4 +325,3 @@ export function ImportFolderEntry(props) {
 
-  var isPicking = Boolean(intake && intake.status === 'picking');
-  var busy = Boolean(intake && (isPicking || intake.status === 'importing'));
+  var busy = Boolean(intake && intake.status === 'importing');
   return React.createElement(DshButton, {
@@ -375,3 +334,2 @@ export function ImportFolderEntry(props) {
     onClick: function () {
-      if (busy) return;
       props.onImportFolder({
@@ -384,3 +342,3 @@ export function ImportFolderEntry(props) {
   dshIcon('IconFolderOpenOutlineRegular', { size: 14 }) || null,
-  React.createElement('span', null, tr(t, isPicking ? 'cases.picking' : busy ? 'intake.importing' : 'intake.importFolderShort')));
+  React.createElement('span', null, tr(t, busy ? 'intake.importing' : 'intake.importFolderShort')));
 }
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `vendor/dsh/packages/client/ui-directory-picker-native/src/client/index.ts`
- `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts`
