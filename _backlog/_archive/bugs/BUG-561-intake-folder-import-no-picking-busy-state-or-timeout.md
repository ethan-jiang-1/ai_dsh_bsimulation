---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-561-intake-folder-import-no-picking-busy-state-or-timeout RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-561: 导入资料文件夹在等待目录选择器期间无禁用/加载反馈、可叠加并发 RPC 且卡死永不恢复

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Folder import action copies external folder into workspace inbox and inserts relative path" / "recover cleanly from stalled empty-state folder pickers"）要求目录选择入口在异步弹窗期间提供清晰的进行中状态、防止重复并发提交，并在选择器挂起/不可用时可超时恢复（`Cases` 空态选择器已为此实现了 `picking` 禁用态与 10s 超时守卫）。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 在空白 Lead 会话点击 `QuickstartDock` 的「导入资料文件夹」或输入框工具栏的「资料文件夹」按钮。
  2. 浏览器发出 `POST /api/directoryPicker/pick`，但界面**没有任何加载/等待提示**（`cueText: null`）、两个按钮均**保持未禁用**（`disabled: false`），用户以为没点到再次点击会叠加并发多个 `POST /api/directoryPicker/pick` 请求。
  3. 当系统目录弹窗在后台挂起或无响应超过 10 秒时，没有任何超时提示或恢复动作，用户完全陷入无反馈黑洞。

## 根因

- **Trigger**：用户点击 `QuickstartDock` 或 `ImportFolderEntry` 的文件夹导入按钮，触发 `importFolderForSession` 调用异步 `uiWorkspace.pickDirectory()`。
- **Mechanism**：`surfaces/intake-actions.mjs`（`importFolderForSession`）直到 `uiWorkspace.pickDirectory()` resolve 后才调用 `setSessionState(sessionId, { status: 'importing' })`，在调用 `pickDirectory()` 之前既没有进入 `picking` 忙碌态（导致 `ImportFolderEntry` 的 `disabled: busy` 为 `false`，`QuickstartDock` 按钮无禁用也无提示，且允许并发重入），也没有像 `surfaces/cases.mjs`（`pickGuardRef` / `pickTimeoutMs`）那样设置可恢复的挂起超时与代际取消守卫。
- **Boundary**：用户正常在原生目录选择器中选中文件夹后仍应进入 `importing` → `ready` 并插入 `manifestRel`；用户主动取消目录选择器仍应静默恢复为空闲态不报错。
- **Falsifier**：在 mock 永不 resolve 的 `uiWorkspace.pickDirectory()` 下点击 `ImportFolderEntry` / `QuickstartDock` 导入按钮：修复前按钮始终可重复点击且 10s 后无任何状态提示；修复后立即进入忙碌禁用态阻止并发调用，超时后恢复按钮并展示明确可恢复提示。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`，打开一个空白 Lead 会话（工作区为 `default-bsim-workspace`）。
2. 在浏览器点击 `QuickstartDock` 中的「导入资料文件夹」或工具栏「资料文件夹」按钮。
3. 观察网络与 DOM：`POST /api/directoryPicker/pick` 挂起期间，DOM 中无任何提示横幅（`cueText: null`），按钮 `disabled` 为 `false`，再次点击继续发出新的 `POST /api/directoryPicker/pick`，等待 10 秒以上仍无任何超时或恢复提示。

## 本该红的检查

- **空间 / 断言缺口**：`tests/contracts/cockpit-intake*.spec.mjs` 仅用立即 resolve 的 mock `pickDirectory()` 测试，未覆盖 pending 期间的忙碌禁用态、防重入并发点击与 stalled picker 超时恢复。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-571`, `BUG-553`, `BUG-568`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-561: importFolderForSession enters picking busy state before picker resolves, blocks concurrent clicks, and recovers on timeout
## 红绿证据

- 先红: AssertionError: picking state missing synchronously before picker resolves, concurrent clicks not blocked, stale settle cleared retry timeout
- 后绿: tests/contracts/cockpit-intake-concierge.spec.mjs :: BUG-561 PASS
- 变异: `pnpm backlog:prove-red BUG-561-intake-folder-import-no-picking-busy-state-or-timeout`

```diff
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
diff --git b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
index 77d74c8a..a476dd8c 100644
--- b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -79,5 +79,5 @@ function renderCueBanner(props) {
 
-  if (intake && (intake.status === 'picking' || intake.status === 'importing')) {
+  if (intake && intake.status === 'importing') {
     return React.createElement('div', { className: 'bsim-intake-cue' },
-      React.createElement('span', null, tr(t, intake.status === 'picking' ? 'cases.picking' : 'intake.importing')));
+      React.createElement('span', null, tr(t, 'intake.importing')));
   }
@@ -261,15 +261,9 @@ export function QuickstartDock(props) {
         typeof props.onImportFolder === 'function'
-          ? (function () {
-            var isPicking = Boolean(intake && intake.status === 'picking');
-            var importBusy = Boolean(intake && (isPicking || intake.status === 'importing'));
-            return React.createElement(DshButton, {
-              variant: 'outline',
-              size: 'sm',
-              disabled: importBusy,
-              onClick: function () {
-                if (importBusy) return;
-                props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
-              },
-            }, dshIcon('IconFolderOpenOutlineRegular', { size: 13 }) || null, tr(t, isPicking ? 'cases.picking' : importBusy ? 'intake.importing' : 'intake.importFolder'));
-          }())
+          ? React.createElement(DshButton, {
+            variant: 'outline',
+            size: 'sm',
+            onClick: function () {
+              props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
+            },
+          }, dshIcon('IconFolderOpenOutlineRegular', { size: 13 }) || null, tr(t, 'intake.importFolder'))
           : null),
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`
