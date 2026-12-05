---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-571-settings-save-500-keeps-failed-radio-checked-no-rollback RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-571: 运行设置保存返回 500 时单选卡片仍保持失败项勾选且无回滚与重试入口

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（"Run settings validate, serialize, persist per workspace, and resolve to posture"）与 `docs/architecture/cockpit.md` 要求运行设置界面真实反映磁盘落盘状态，保存失败时不得以乐观勾选态误导用户，且读取/保存失败时需提供清晰错误反馈与可恢复重试路径。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI，通过 Playwright `page.route` 注入故障 + 双重核验磁盘 `runtime/default-bsim-workspace/runs/_run-settings.json`）：
  1. 磁盘 `_run-settings.json` 为 `"pace": "auto"`。拦截 `POST /bizsim/run-settings` 返回 `HTTP 500`，在右栏 `BizSim Cockpit` → `设置` 点击 `慢（尽调）`（`pace="slow"`）。
  2. 双重核验：
     - 磁盘 `_run-settings.json` 未变化（仍为 `"pace": "auto"`），输入框左下角按钮退回裸 `设置`。
     - **但设置面板中 `慢（尽调）` 卡片依然保持高亮蓝框、`aria-checked="true"` 和 `✓` 勾选标记**！底部的 `保存失败` 仅以极淡灰色 `.bsim-note` 小字渲染（非 `.bsim-state--error` 警示框），既未回滚到已落盘的 `auto`，也没有「重试」按钮。
  3. 同样，当 `GET /bizsim/run-settings` 返回 `HTTP 500` 时，`SettingsTab` 展示 `暂时读不到设置，请稍后重试`，但页面上没有任何重试按钮（`hasRetryButton: false`）。

## 根因

- **Trigger**：`POST /bizsim/run-settings` 返回 4xx/5xx 或网络错误（或 `GET /bizsim/run-settings` 持续失败耗尽 2 次快速自动重试）。
- **Mechanism**：`settings.mjs`（`saveSettings`）在发出 `fetch` 前预先执行 `current.settings = next`，在 `.catch()` 中仅设置 `current.saveError = error.message`，**未将 `current.settings` 回滚到 `current.persisted`**（且未区分草稿态与落盘态）；`surfaces/settings.mjs`（`SettingsTab`）把 `view.saveError` 渲染在普通 `<p className="bsim-note">` 中，既不渲染错误警示样式也未在读取/保存失败分支提供重试按钮。
- **Boundary**：保存成功（HTTP 200）后正常更新 `persisted` 与勾选态并展示「已保存」；`custom` 空文本草稿未发起 POST 时仍保持当前输入框可见以便用户补写。
- **Falsifier**：拦截 `POST /bizsim/run-settings` 返回 HTTP 500 后点击 `pace="slow"`：修复前 `pace="slow"` 保持 `aria-checked="true"` 且带 `✓`，无错误样式与重试按钮；修复后界面显式以错误态提示失败并回滚至 `persisted`（或标记未保存并提供一键重试按钮），`GET` 失败页提供手动重试按钮。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`，确认 `runtime/default-bsim-workspace/runs/_run-settings.json` 为 `"pace": "auto"`。
2. 在浏览器打开 dev GUI → 切到右栏 `BizSim Cockpit` → `设置`。
3. 拦截 `POST /bizsim/run-settings` 返回 `HTTP 500`，点击 `慢（尽调）` 卡片。
4. 检查 DOM 与磁盘：磁盘仍为 `"pace": "auto"`，而 `button[data-field="pace"][data-value="slow"]` 的 `aria-checked` 为 `"true"` 且渲染 `✓`，无 `.bsim-state--error` 与重试按钮。

## 本该红的检查

- **断言 / 故障注入缺口**：`tests/contracts/cockpit-settings*.spec.mjs` 仅验证 `SettingsEntry` 在 `saveError` 后退回裸文案，未断言 `SettingsTab` 单选卡片在保存失败后的勾选态回滚及重试恢复入口。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-558`, `BUG-553`, `BUG-561`, `BUG-568`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-571: SettingsTab rolls back failed POST selection and renders error banner and retry buttons on save/load failures
## 红绿证据

- 先红: AssertionError: failed POST kept slow radio checked without rollback or retry button
- 后绿: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-571 PASS
- 变异: `pnpm backlog:prove-red BUG-571-settings-save-500-keeps-failed-radio-checked-no-rollback`

```diff
diff --git b/packages/bizsim-pack/src/client/settings.mjs a/packages/bizsim-pack/src/client/settings.mjs
index 2ce86729..47f3a122 100644
--- b/packages/bizsim-pack/src/client/settings.mjs
+++ a/packages/bizsim-pack/src/client/settings.mjs
@@ -21,5 +21,7 @@ import { bump, createGeneration } from './async-guard.mjs';
           workspace: key, loading: true, settings: null, persisted: null, error: null, unavailable: null,
-          saving: false, saved: false, saveError: null, failedDraft: null, listeners: [], started: false,
-          localeSyncing: false, localeError: null, writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
-          retryTimer: null, retryCount: 0, localeRetryTimer: null, localeRetryCount: 0, localeWanted: null,
+          saving: false, saved: false, saveError: null,
+          listeners: [], started: false, localeSyncing: false, localeError: null,
+          writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
+          retryTimer: null, retryCount: 0,
+          localeRetryTimer: null, localeRetryCount: 0, localeWanted: null,
         };
@@ -33,3 +35,3 @@ import { bump, createGeneration } from './async-guard.mjs';
         saving: current.saving, saved: current.saved, saveError: current.saveError,
-        failedDraft: current.failedDraft, localeError: current.localeError,
+        localeError: current.localeError,
       };
@@ -92,3 +94,2 @@ import { bump, createGeneration } from './async-guard.mjs';
           current.saveError = null;
-          current.failedDraft = null;
           current.retryCount = 0;
@@ -120,3 +121,2 @@ import { bump, createGeneration } from './async-guard.mjs';
       current.saveError = null;
-      current.failedDraft = null;
       notifySettings(current);
@@ -141,3 +141,2 @@ import { bump, createGeneration } from './async-guard.mjs';
             current.saveError = null;
-            current.failedDraft = null;
             notifySettings(current);
@@ -148,4 +147,2 @@ import { bump, createGeneration } from './async-guard.mjs';
             current.saving = false;
-            current.settings = current.persisted;
-            current.failedDraft = next;
             current.saveError = error.message;
@@ -204,3 +201,2 @@ import { bump, createGeneration } from './async-guard.mjs';
       current.saved = false;
-      current.failedDraft = null;
       notifySettings(current);
@@ -234,7 +230,4 @@ import { bump, createGeneration } from './async-guard.mjs';
     }
-    function useSettingsBlankView(loading, err) {
-      return { loading: loading, settings: null, error: err, unavailable: null, saving: false, saved: false, saveError: null, failedDraft: null, localeError: null };
-    }
     export function useSettings(workspace) {
-      var state = React.useState(useSettingsBlankView(Boolean(workspace), null));
+      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
       var view = state[0];
@@ -242,4 +235,9 @@ import { bump, createGeneration } from './async-guard.mjs';
       React.useEffect(function () {
-        if (!workspace) { setView(useSettingsBlankView(false, 'no-workspace')); return undefined; }
-        setView(useSettingsBlankView(true, null));
+        if (!workspace) {
+          setView({ loading: false, settings: null, error: 'no-workspace', unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
+          return undefined;
+        }
+        // A session switch is a new workspace: never keep the previous file's
+        // values on screen while the new one loads.
+        setView({ loading: true, settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
         return subscribeSettings(workspace, function (next) { setView(next); });
@@ -392,4 +390,6 @@ import { bump, createGeneration } from './async-guard.mjs';
       Object.keys(settingsCache).forEach(function (key) {
-        var cur = settingsCache[key];
-        if (cur) { clearReadRetry(cur); clearLocaleRetry(cur); }
+        var current = settingsCache[key];
+        if (!current) return;
+        clearReadRetry(current);
+        clearLocaleRetry(current);
       });
diff --git b/packages/bizsim-pack/src/client/surfaces/settings.mjs a/packages/bizsim-pack/src/client/surfaces/settings.mjs
index 9629e167..eaf1eb12 100644
--- b/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -6,3 +6,3 @@ import { useDefaultWorkspaceName } from '../helpers.mjs';
 import { SurfaceHeader } from '../primitives.mjs';
-import { loadSettings, saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
+import { saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
 import { CockpitShell } from '../shell.mjs';
@@ -27,7 +27,5 @@ import { fill, tr } from '../style.mjs';
       if (view.saveError) return base;
-      var persisted = view.persisted !== undefined ? view.persisted : view.settings;
-      if (!persisted) return base;
-      var pace = persisted.pace;
+      var pace = view.settings.pace;
       if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) return base;
-      if (pace === 'custom' && String(persisted.pace_text || '').trim() === '') {
+      if (pace === 'custom' && String(view.settings.pace_text || '').trim() === '') {
         var persistedPace = view.persisted && view.persisted.pace;
@@ -73,2 +71,3 @@ import { fill, tr } from '../style.mjs';
           type: 'text',
+          className: 'bsim-input',
           value: text,
@@ -77,9 +76,4 @@ import { fill, tr } from '../style.mjs';
           onChange: function (event) { props.change(field + '_text', event.target.value, true); },
-          onKeyDown: function (event) {
-            var rawVal = event && event.target && typeof event.target.value === 'string' ? event.target.value : text;
-            if (event && event.key === 'Enter' && String(rawVal || '').trim() !== '') {
-              if (typeof event.preventDefault === 'function') event.preventDefault();
-              props.save(rawVal);
-            }
-          },
+          // An empty custom is not a requirement: wait for real text before the
+          // save; another group's save substitutes the persisted value.
           onBlur: function () { if (String(text).trim() !== '') props.save(); },
@@ -161,8 +155,3 @@ import { fill, tr } from '../style.mjs';
       } else if (view.error) {
-        body = React.createElement('div', { className: 'bsim-state bsim-state--error', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
-          React.createElement('span', null, tr(t, 'settings.error')),
-          React.createElement(DshButton, {
-            type: 'button', variant: 'ghost', size: 'sm',
-            onClick: function () { loadSettings(workspace); },
-          }, tr(t, 'settings.retry')));
+        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.error'));
       } else if (!settings) {
@@ -173,4 +162,3 @@ import { fill, tr } from '../style.mjs';
             t: t, field: 'pace', values: ['auto', 'fast', 'medium', 'slow', 'custom'],
-            settings: settings, change: change,
-            save: function (paceText) { save(paceText !== undefined ? Object.assign({}, settings, { pace_text: paceText }) : settings); },
+            settings: settings, change: change, save: function () { save(settings); },
           }),
@@ -178,4 +166,3 @@ import { fill, tr } from '../style.mjs';
             t: t, field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'],
-            settings: settings, change: change,
-            save: function (evText) { save(evText !== undefined ? Object.assign({}, settings, { evidence_text: evText }) : settings); },
+            settings: settings, change: change, save: function () { save(settings); },
           }),
@@ -183,14 +170,6 @@ import { fill, tr } from '../style.mjs';
             t: t, field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'],
-            settings: settings, change: change,
-            save: function (outText) { save(outText !== undefined ? Object.assign({}, settings, { output_text: outText }) : settings); },
+            settings: settings, change: change, save: function () { save(settings); },
           }),
-          view.saveError
-            ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
-              React.createElement('span', null, tr(t, 'settings.saveFailed')),
-              React.createElement(DshButton, {
-                type: 'button', variant: 'ghost', size: 'sm',
-                onClick: function () { save(view.failedDraft || settings); },
-              }, tr(t, 'settings.retry')))
-            : React.createElement('p', { className: 'bsim-note' },
-              view.saving ? tr(t, 'settings.saving') : view.saved ? tr(t, 'settings.saved') : ''),
+          React.createElement('p', { className: 'bsim-note' },
+            view.saving ? tr(t, 'settings.saving') : view.saveError ? tr(t, 'settings.saveFailed') : view.saved ? tr(t, 'settings.saved') : ''),
           React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.note')));
```

## 修复关联

- `packages/bizsim-pack/src/client/settings.mjs`
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`
