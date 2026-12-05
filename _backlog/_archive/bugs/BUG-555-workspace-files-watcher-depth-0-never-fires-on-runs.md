---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-555-workspace-files-watcher-depth-0-never-fires-on-runs RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-555: workspaceFiles.changes 仅监听工作区根目录（depth: 0），runs/case-*/** 写入永不触发实时刷新

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（"Single host projection store stays read-only and race-safe"："workspace file events invalidate cached projections cleanly"）与 `docs/architecture/cockpit.md` 规定客户端通过 `remote.workspaceFiles.changes` 监听工作区文件变更并实时失效投影缓存。
- **实际观察**（核对 `packages/bizsim-pack/src/client/enhancements.mjs:104-135` 与真实 `vendor/dsh` `workspace-files` / `fs-local` 源码）：
  - `watchWorkspaceFiles` 传入 `dir = rec.cwd`（项目工作区根目录，例如 `/path/to/default-bsim-workspace`）调用 `wf.changes(sid, dir, lifetime)`。
  - 真实 DSH 的 `vendor/dsh/packages/api/workspace-files/src/changes.ts:79` 调用 `ctx.fs.watch(target, ...)`，而 `vendor/dsh/packages/fs/fs-local/src/index.ts:75-78` 固定以 `{ ignoreInitial: true, depth: 0 }` 启动 chokidar（`vendor/dsh/packages/fs/fs/README.md:38` 明文声明仅监听"one file or a directory's direct entries"）。
  - BizSim 的案件文件全部位于 2–4 层子目录（`<cwd>/runs/case-<slug>/state.json`、`assessment/DECISION.json`、`deliverables/FINAL.md` 等），在 `depth: 0` 下**永远不会产生任何 `change` 帧**。每个活跃会话却一直占着一条 Host 文件监听器和 RPC 流，实时刷新完全失效（全靠 2s 轮询兜底）。

## 根因

- **Trigger**：活跃 BizSim 会话订阅投影后，案件子目录 `<cwd>/runs/case-<slug>/**` 发生任意文件写入。
- **Mechanism**：`enhancements.mjs`（`watchWorkspaceFiles`）误以为 `remote.workspaceFiles.changes(sid, dir, lifetime)` 是递归目录监听，将项目根目录 `rec.cwd` 传入监听；但 DSH `fs-local` 契约明确仅监听 `depth: 0`（直接子项），导致所有深层案件目录变更完全不可见。
- **Boundary**：解除订阅或插件 `dispose()` 时必须继续正确释放已打开的流；在无绑定案件的空白会话中不产生多余报错。
- **Falsifier**：在真实 DSH 运行时对 `<cwd>/runs/case-<slug>/state.json` 执行写入：修复前 `wf.changes(sid, cwd, lifetime)` 收到 0 条 `change` 帧；修复后监听绑定案件的真实目标目录（如 `runPath` 及其已知子目录，或在检测到 `runPath` 后动态切换）能即时收到 `change` 帧并触发 `refreshProjection`。

## 复现

1. 核对 `vendor/dsh/packages/fs/fs-local/src/index.ts:75-78`（`chokidar.watch(target, { ignoreInitial: true, depth: 0 })`）与 `packages/bizsim-pack/src/client/enhancements.mjs:116-121`（`dir = rec.cwd; wf.changes(sid, dir, lifetime)`）。
2. 启动隔离 dev GUI 打开绑定了 `case-rich` 的会话，修改 `<workspace>/runs/case-rich/state.json` 的 mtime 或内容，观察 `wf.changes` 流不会向前端推送任何 `change` 事件。

## 本该红的检查

- **入口 / 契约缺口**：`tests/contracts/cockpit-client.spec.mjs` 使用手工推送 `{ kind: 'change' }` 帧的 mock `workspaceFiles.changes`，未按 `vendor/dsh` `fs-local` 的 `depth: 0` 非递归契约验证真实路径层级。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-571`, `BUG-553`, `BUG-561`, `BUG-568`, `BUG-573`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: BUG-555: watchWorkspaceFiles watches bound runPath artifact targets rather than shallow workspace root depth-0
## 红绿证据

- 先红: AssertionError: watchWorkspaceFiles watched ["/ws"] instead of bound runPath depth-0 targets
- 后绿: tests/contracts/cockpit-client.spec.mjs :: BUG-555 PASS
- 变异: `pnpm backlog:prove-red BUG-555-workspace-files-watcher-depth-0-never-fires-on-runs`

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
```

## 修复关联

- `packages/bizsim-pack/src/client/enhancements.mjs`
- `vendor/dsh/packages/api/workspace-files/src/changes.ts`
- `vendor/dsh/packages/fs/fs-local/src/index.ts`
