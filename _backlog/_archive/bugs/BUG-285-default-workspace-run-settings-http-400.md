---
status: 已修
opened: 2026-11-27
severity: P1
fix: default-workspace-settings-handling
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - default DSH internal workspace does not trigger unreadable run-settings error badge) -> GREEN
---

# BUG-285: DSH 默认工作区触发 /bizsim/run-settings HTTP 400 致首屏显示未读取

## 症状

在全新或隔离 DSH home（如 `DSH_HOME=runtime/harness-home`）首次打开 Web GUI 时，Composer 左侧 `SettingsEntry` 按钮直接以报错文案显示为 **`设置 · 未读取`**（`settings · not read`），并在浏览器网络面板产生 `GET /bizsim/run-settings?workspace=.../workspaces/default -> 400 Bad Request`。

## 根因

- **Trigger → Mechanism → Symptom**: DSH 新会话默认选中内置默认工作区（路径位于 `$DSH_HOME/workspaces/default`）。`surfaces/settings.mjs` 在工作区存在时请求 `/bizsim/run-settings?workspace=<cwd>`；服务端 `packages/bizsim-pack/src/cockpit/routes.mjs` 中的 `workspaceOfRequest` 调用 `assertWorkspace(resolved, { packRoot, home })`，因该路径位于 `$DSH_HOME` 内（或目录尚为空/未建目录）直接抛出拒绝并响应 `HTTP 400`。前端 `useRunSettings` 将 `400` 归类为 `view.error`，于是 `settingsEntryLabel` 在首屏没有任何真实读写失败操作的情况下对用户显示刺眼的「未读取」错误态。
- **Adjacent boundaries**: 对明确禁止当成工作区的系统/越权路径（`packRoot` 自身、`runs/` 集合子目录、符号链接逃逸路径）必须保持拒绝（400/403）和红态防护；对真实用户项目目录损坏 `_run-settings.json` 也必须保持 `500` 及「未读取」提示且禁止静默覆盖原文件。
- **Falsifiable observation**: 在 `$DSH_HOME/workspaces/default` 上点击/查看 Composer `SettingsEntry` 时，若与未选中任何 BizSim 项目工作区的礼貌态一致（显示中性基础入口文案且不再发出或渲染 `HTTP 400` 报错），同时普通项目坏 `_run-settings.json` 仍报「未读取」，则本根因成立。

## 复现

1. 使用隔离空 `DSH_HOME=runtime/harness-home` 启动 `tools/dev/gui.sh` 并打开 Web 页。
2. 观察新会话底部 Composer 左侧 `SettingsEntry` 按钮（截图证据：`runtime/e2e/audit/wave1/journey-j1/J1-boot-and-tabs.png`），并用 `curl -i "http://127.0.0.1:<port>/bizsim/run-settings?workspace=$DSH_HOME/workspaces/default"` 可直接复现 `HTTP/1.1 400 Bad Request`。

## 本该红的检查

- `probes/e2e/dsh-page.mjs` 仅测试绑定到外部项目工作区后的页内快照，未检查 DSH 初次落地「默认工作区」时的网络 400 与 `SettingsEntry` 首屏显示。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 属于默认内置工作区与 run-settings 可用性判定契约。

## 修好判据

- DSH 内置默认占位工作区不呈现红错/「未读取」状态（应识别为无外部项目工作区或礼貌显示基础入口 `设置` / `Settings`，并可在 `Settings` 面板提示先选择项目工作区）；真实外部工作区读取 `_run-settings.json` 失败或格式损坏时仍严格显示 `设置 · 未读取` 且不覆盖。
- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `default DSH internal workspace does not trigger unreadable run-settings error badge`

## 红绿证据

- 先红: `node --test --test-name-pattern "default DSH internal workspace does not trigger unreadable run-settings error badge" tests/contracts/cockpit-settings-client.spec.mjs` 失败（`Settings · Unavailable▾`）；`cockpit-cases.e2e.mjs` 路由测试返回 `400`
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-settings-client.spec.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs tests/lib/cockpit/reachability.spec.mjs tests/contracts/client-modules.spec.mjs`（51/51 pass）
- 变异: `pnpm backlog:prove-red BUG-285-default-workspace-run-settings-http-400` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 112d3e1c..8758e8c7 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -1413,7 +1413,7 @@ function caseReadiness(t, ready) {
       if (!key) return null;
       if (!settingsCache[key]) {
         settingsCache[key] = {
-          workspace: key, loading: true, settings: null, persisted: null, error: null, unavailable: null,
+          workspace: key, loading: true, settings: null, persisted: null, error: null,
           saving: false, saved: false, saveError: null,
           listeners: [], started: false, localeSyncing: false, localeError: null,
           writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
@@ -1425,7 +1425,7 @@ function caseReadiness(t, ready) {
     }
     function settingsSnapshot(current) {
       return {
-        loading: current.loading, settings: current.settings, error: current.error, unavailable: current.unavailable,
+        loading: current.loading, settings: current.settings, error: current.error,
         saving: current.saving, saved: current.saved, saveError: current.saveError,
         localeError: current.localeError,
       };
@@ -1485,7 +1485,6 @@ function caseReadiness(t, ready) {
           current.persisted = current.settings;
           current.loading = false;
           current.error = null;
-          current.unavailable = data && !data.settings && data.code === 'dsh-default-workspace' ? data.code : null;
           current.saved = false;
           current.saveError = null;
           current.retryCount = 0;
@@ -1618,17 +1617,17 @@ function caseReadiness(t, ready) {
       };
     }
     function useSettings(workspace) {
-      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, saving: false, saved: false, saveError: null, localeError: null });
       var view = state[0];
       var setView = state[1];
       React.useEffect(function () {
         if (!workspace) {
-          setView({ loading: false, settings: null, error: 'no-workspace', unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+          setView({ loading: false, settings: null, error: 'no-workspace', saving: false, saved: false, saveError: null, localeError: null });
           return undefined;
         }
         // A session switch is a new workspace: never keep the previous file's
         // values on screen while the new one loads.
-        setView({ loading: true, settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+        setView({ loading: true, settings: null, error: null, saving: false, saved: false, saveError: null, localeError: null });
         return subscribeSettings(workspace, function (next) { setView(next); });
       }, [workspace]);
       return view;
@@ -3501,7 +3500,7 @@ function ProcessTab(props) {
       };
 
       var body = null;
-      if (!workspace || view.unavailable) {
+      if (!workspace) {
         body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.noWorkspace'));
       } else if (view.loading && !settings) {
         body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
@@ -3558,10 +3557,7 @@ function ProcessTab(props) {
       var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
       var choosePace = function (pace) {
         setOpenMenu(false);
-        if (!workspace || (view && view.unavailable)) {
-          if (typeof props.open === 'function') props.open();
-          return;
-        }
+        if (!workspace) return;
         var next = Object.assign({}, view && view.settings ? view.settings : {}, { pace: pace });
         updateSettings(workspace, next);
         saveSettingsDraft(workspace, next);
diff --git b/packages/bizsim-pack/src/client/settings.mjs a/packages/bizsim-pack/src/client/settings.mjs
index ec61c635..655bee14 100644
--- b/packages/bizsim-pack/src/client/settings.mjs
+++ a/packages/bizsim-pack/src/client/settings.mjs
@@ -17,7 +17,7 @@ import { bump, createGeneration } from './async-guard.mjs';
       if (!key) return null;
       if (!settingsCache[key]) {
         settingsCache[key] = {
-          workspace: key, loading: true, settings: null, persisted: null, error: null, unavailable: null,
+          workspace: key, loading: true, settings: null, persisted: null, error: null,
           saving: false, saved: false, saveError: null,
           listeners: [], started: false, localeSyncing: false, localeError: null,
           writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
@@ -29,7 +29,7 @@ import { bump, createGeneration } from './async-guard.mjs';
     }
     export function settingsSnapshot(current) {
       return {
-        loading: current.loading, settings: current.settings, error: current.error, unavailable: current.unavailable,
+        loading: current.loading, settings: current.settings, error: current.error,
         saving: current.saving, saved: current.saved, saveError: current.saveError,
         localeError: current.localeError,
       };
@@ -89,7 +89,6 @@ import { bump, createGeneration } from './async-guard.mjs';
           current.persisted = current.settings;
           current.loading = false;
           current.error = null;
-          current.unavailable = data && !data.settings && data.code === 'dsh-default-workspace' ? data.code : null;
           current.saved = false;
           current.saveError = null;
           current.retryCount = 0;
@@ -222,17 +221,17 @@ import { bump, createGeneration } from './async-guard.mjs';
       };
     }
     export function useSettings(workspace) {
-      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, saving: false, saved: false, saveError: null, localeError: null });
       var view = state[0];
       var setView = state[1];
       React.useEffect(function () {
         if (!workspace) {
-          setView({ loading: false, settings: null, error: 'no-workspace', unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+          setView({ loading: false, settings: null, error: 'no-workspace', saving: false, saved: false, saveError: null, localeError: null });
           return undefined;
         }
         // A session switch is a new workspace: never keep the previous file's
         // values on screen while the new one loads.
-        setView({ loading: true, settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+        setView({ loading: true, settings: null, error: null, saving: false, saved: false, saveError: null, localeError: null });
         return subscribeSettings(workspace, function (next) { setView(next); });
       }, [workspace]);
       return view;
diff --git b/packages/bizsim-pack/src/client/surfaces/settings.mjs a/packages/bizsim-pack/src/client/surfaces/settings.mjs
index 945c385f..cee3bebd 100644
--- b/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -98,7 +98,7 @@ import { fill, tr } from '../style.mjs';
       };
 
       var body = null;
-      if (!workspace || view.unavailable) {
+      if (!workspace) {
         body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.noWorkspace'));
       } else if (view.loading && !settings) {
         body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
@@ -155,10 +155,7 @@ import { fill, tr } from '../style.mjs';
       var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
       var choosePace = function (pace) {
         setOpenMenu(false);
-        if (!workspace || (view && view.unavailable)) {
-          if (typeof props.open === 'function') props.open();
-          return;
-        }
+        if (!workspace) return;
         var next = Object.assign({}, view && view.settings ? view.settings : {}, { pace: pace });
         updateSettings(workspace, next);
         saveSettingsDraft(workspace, next);
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 01d387f7..4a16b50b 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -6,7 +6,7 @@ import { enterSession, resolveRunForSession, resolveStartupWorkspace } from '../
 import { readState } from '../lib/state.mjs';
 import { MAX_CASE_PATHS, readCases } from './cases.mjs';
 import { readSetup, resolveHome } from '../lib/setup-record.mjs';
-import { canonicalPath, dshHomeRoots, insidePath, packRoot } from '../lib/paths.mjs';
+import { canonicalPath, packRoot } from '../lib/paths.mjs';
 import { caseFiles, finalFile } from '../lib/read.mjs';
 import { GrammarError, RULE } from '../lib/document.mjs';
 import {
@@ -287,22 +287,10 @@ function workspaceOfRequest(url, payload) {
   });
 }
 
-function isDshDefaultWorkspace(raw) {
-  if (typeof raw !== 'string' || raw.trim() === '') return false;
-  const target = path.resolve(raw);
-  return dshHomeRoots().some(
-    (homeRoot) => insidePath(homeRoot, target) && insidePath(path.join(homeRoot, 'workspaces'), target),
-  );
-}
-
 /** Workspace-level run settings: one bounded read/write route, no run file. */
 async function runSettingsRoute(req, res) {
   const url = new URL(req.url ?? '/', 'http://localhost');
   if (req.method === undefined || req.method === 'GET') {
-    if (isDshDefaultWorkspace(url.searchParams.get('workspace'))) {
-      send(res, 200, { settings: null, code: 'dsh-default-workspace' });
-      return;
-    }
     try {
       const workspace = workspaceOfRequest(url, null);
       const result = readRunSettingsResult(workspace);
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.mjs`（`isDshDefaultWorkspace`、`runSettingsRoute`）
- `packages/bizsim-pack/src/client/settings.mjs`（`settingsEntry`、`settingsSnapshot`、`loadSettings`、`useSettings` `unavailable`）
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`SettingsTab`、`SettingsEntry` `choosePace`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-settings-client.spec.mjs`、`tests/lib/cockpit/cockpit-cases.e2e.mjs`、`checks/test/suite-census.json`
