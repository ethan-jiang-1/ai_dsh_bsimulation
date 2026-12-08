---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-directory-picker-timeout-classification
family: none
review: agent
reviewed: 2026-12-05
reviewer: agent
review_note: backlog:prove-red BUG-594-import-folder-picker-timeout RED then GREEN
---

# BUG-594: 导入资料文件夹：10 秒超时把人正常选目录误报为「不支持目录选择器」并丢弃结果

## 症状

在隔离 dev GUI（Web，macOS，built CLI）的空白 Lead 会话里点「导入资料文件夹」：

- 期望：DSH 原生目录对话框保持打开，用户选多久都可以；选中目录后走
  `POST /bizsim/intake/import`，插入 `manifestRel`（[cockpit/ui spec](../../openspec/specs/cockpit/ui/spec.md)
  的 “Folder import action copies external folder into workspace inbox…”）。
- 实际：约 10 秒后界面翻成「当前环境暂不支持目录选择器，可将单份计划书直接拖入输入框。」，
  而对话框仍在等待；用户随后选中目录也不会导入。
- 契约还要求 Cases 空态从“stalled empty-state folder pickers”中干净恢复
  （同名 spec 的 “Cases hub lists…”）：恢复不能把“人还在选”说成“环境不支持”。

## 根因

`importFolderForSession`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）
把 `pickDirectoryFromHost` 放进 `createLatestAction().run(..., { timeoutMs: 10000 })`：
这个 10 秒预算被当成“数据请求”的预算，实际却是一段**人工模态对话框**的时间。

机制：
- 10 秒到点 → `createLatestAction` reject `{ code: 'timeout' }` 并 bump generation；
- `importFolderForSession` 的 catch 把 `timeout` 和 `no-picker` 归为同一桶
  （`code = (err.code === 'no-picker' || err.code === 'timeout') ? 'no-picker' : 'network'`），
  于是健康的慢选择器被报成“环境不支持”；
- 选择器之后返回的目录落在已 bump 的 generation 上，被 `stale` 丢弃，导入永远不执行。

`Cases` 的 `pickProject` 同形：默认 10 秒，`timeout` 被映射成
`cases.pickUnavailable`（`cases.mjs`）。

Boundary：真正缺失/不可用的选择器（`no-picker`）、用户取消（`null`）、选择器 rejection
必须保持现有提示；导入阶段耗时不受这个计时器约束（已有测试）。

## 复现

真实入口：dev GUI 的 `导入资料文件夹`，用一个“慢但成功”的宿主选择器，不弹 OS 对话框：

```sh
mkdir -p runtime/picker-shim
printf '#!/bin/sh\nsleep 12\nprintf "%%s\\n" "/tmp/bsim-picker-fixture"\n' > runtime/picker-shim/osascript
chmod +x runtime/picker-shim/osascript
PATH="$PWD/runtime/picker-shim:$PATH" bash tools/dev/gui.sh --json
```

打开打印的 URL，点「导入资料文件夹」：

- ~0.8s：`正在选择目录…`
- ~10s：`当前环境暂不支持目录选择器…`（同时宿主选择器仍 pending）
- 12s：选择器返回 `/tmp/bsim-picker-fixture`；界面不导入、不插入路径。

永久回归用 mock timers + 一个 30s 后仍在等待的选择器把同一机制钉住。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 的 BUG-561 用例**断言**了错误分类
（“stalled picker must time out cleanly to recoverable no-picker error”），
`tests/contracts/cockpit-cases-client.spec.mjs` 也断言 timeout → `cases.pickUnavailable`：
检查面是绿的，因为断言写成了错误契约。缺的检查是“人还在选”与“选择器不可用”没有区分，
timeout 只用 40ms 预算验证过。

## 修复编组

- 编组: solo
- rejected 检查: R-041（不把 uiWorkspace 加进顶层 inject）、R-042（文案只进双语字典）、R-043（client 走 rolldown 构建）均不复活

## 修好判据

- 永久回归: `tests/contracts/cockpit-intake-concierge.spec.mjs` :: `BUG-594: default folder pick waits for a human decision instead of timing out at 10s`
- 补充回归: `tests/contracts/cockpit-intake-concierge.spec.mjs` :: `BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"`（显式 timeout → `intake.err.pickerTimeout`，绝不显示 `intake.err.noPicker`）
- Boundary（保持绿）：`no-picker`、取消、导入、Cases 默认 >30s 选择与显式 timeout → `cases.pickTimeout`、Cases `no-picker` → `cases.pickUnavailable`、慢导入（`cockpit-view-model.spec.mjs` 的既有用例）。

## 红绿证据

- 先红: `node --test --test-name-pattern="BUG-594" tests/contracts/cockpit-intake-concierge.spec.mjs` -> default pick timed out at 10s (`'error' !== 'picking'`); explicit timeout yielded `'no-picker'` instead of `'picker-timeout'`
- 后绿: `node --test --test-name-pattern="BUG-594" tests/contracts/cockpit-intake-concierge.spec.mjs` -> 2/2 pass
- 变异: `pnpm backlog:prove-red BUG-594-import-folder-picker-timeout`

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 7620d276..172db8ff 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -1,7 +1,7 @@
 // Client module: surfaces/cases.js.
 
 import { React } from '../react.mjs';
-import { classifyPickerError, createLatestAction, resolvePickerTimeoutMs } from '../async-guard.mjs';
+import { createLatestAction } from '../async-guard.mjs';
 import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
 import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf } from '../cases.mjs';
 import { RunSetState, projectionState, useDefaultWorkspaceName } from '../helpers.mjs';
@@ -234,7 +234,7 @@ export function Cases(props) {
           disabled: picking.busy || typeof props.pickProject !== 'function',
           onClick: function () {
             if (picking.busy || typeof props.pickProject !== 'function') return;
-            var timeoutMs = resolvePickerTimeoutMs(props.pickTimeoutMs);
+            var timeoutMs = typeof props.pickTimeoutMs === 'number' && props.pickTimeoutMs > 0 ? props.pickTimeoutMs : 10000;
             setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
             pickActionRef.current.run(function () {
               return props.pickProject();
@@ -245,12 +245,9 @@ export function Cases(props) {
               if (picked) retry();
             }).catch(function (error) {
               if (!mountedRef.current) return;
-              var kind = classifyPickerError(error);
-              var msg = kind === 'no-picker'
+              var msg = error && error.code === 'timeout'
                 ? tr(t, 'cases.pickUnavailable')
-                : kind === 'timeout'
-                  ? tr(t, 'cases.pickTimeout')
-                  : (error && error.message ? error.message : String(error));
+                : (error && error.message ? error.message : String(error));
               setPicking(function (prev) {
                 return { busy: false, error: msg, canceled: false, workspace: prev.workspace };
               });
diff --git b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
index 8d37e3b7..804e6852 100644
--- b/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/intake-actions.mjs
@@ -2,7 +2,7 @@
 // Session-scoped folder import state + DSH native pickDirectory() -> POST /bizsim/intake/import bridge.
 
 import { React } from '../react.mjs';
-import { bump, classifyPickerError, createGeneration, createLatestAction, resolvePickerTimeoutMs } from '../async-guard.mjs';
+import { bump, createGeneration, createLatestAction } from '../async-guard.mjs';
 import { DshButton, dshIcon } from '../dsh-primitives.mjs';
 import { pickDirectoryFromHost } from '../helpers.mjs';
 import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
@@ -170,7 +170,6 @@ export function isDshDefaultWorkspacePath(cwd) {
 export function intakeErrorKey(code) {
   if (code === 'no-workspace') return 'settings.noWorkspace';
   if (code === 'no-picker') return 'intake.err.noPicker';
-  if (code === 'picker-timeout') return 'intake.err.pickerTimeout';
   if (code === 'dsh-default-workspace') return 'intake.err.defaultWorkspace';
   if (code === 'unsupported_standalone_excel') return 'intake.err.excel';
   if (code === 'unsupported_legacy_office') return 'intake.err.legacyOffice';
@@ -252,7 +251,7 @@ export function importFolderForSession(opts) {
   if (!pickActionsBySession[pickKey]) pickActionsBySession[pickKey] = createLatestAction();
   var action = pickActionsBySession[pickKey];
   var runGen = hostDefaultGeneration.value;
-  var timeoutMs = resolvePickerTimeoutMs(opts && opts.pickTimeoutMs);
+  var timeoutMs = opts && typeof opts.pickTimeoutMs === 'number' && opts.pickTimeoutMs > 0 ? opts.pickTimeoutMs : 10000;
   setSessionState(sessionId, { status: 'picking' });
 
   return action.run(function () {
@@ -306,13 +305,8 @@ export function importFolderForSession(opts) {
     });
   }).catch(function (err) {
     if (runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true };
-    var kind = classifyPickerError(err);
-    var code = kind === 'no-picker' ? 'no-picker' : kind === 'timeout' ? 'picker-timeout' : 'network';
-    var msg = kind === 'no-picker'
-      ? tr(t, 'intake.err.noPicker')
-      : kind === 'timeout'
-        ? tr(t, 'intake.err.pickerTimeout')
-        : (err && err.message ? err.message : String(err));
+    var code = (err && (err.code === 'no-picker' || err.code === 'timeout')) ? 'no-picker' : 'network';
+    var msg = code === 'no-picker' ? tr(t, 'intake.err.noPicker') : (err && err.message ? err.message : String(err));
     setSessionState(sessionId, { status: 'error', errorCode: code, errorMessage: msg });
     return { ok: false, code: code, error: msg };
   });
```

## 修复关联

- Fix change: `openspec/changes/archive/2026-12-05-fix-directory-picker-timeout-classification`
- 共享超时预算与错误分类：`packages/bizsim-pack/src/client/async-guard.mjs`
- 选择器动作与错误分类：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- Cases 空态选择器超时与不可用映射：`packages/bizsim-pack/src/client/surfaces/cases.mjs`
- 文案：`packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`、`packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`
- 构建产物：`packages/bizsim-pack/client/client.js`
- 永久回归：`tests/contracts/cockpit-intake-concierge.spec.mjs`、`tests/contracts/cockpit-cases-client.spec.mjs`、`tests/contracts/cockpit-view-model.spec.mjs`
