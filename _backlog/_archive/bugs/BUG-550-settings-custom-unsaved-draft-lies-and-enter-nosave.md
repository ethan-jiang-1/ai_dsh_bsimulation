---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-550-settings-custom-unsaved-draft-lies-and-enter-nosave RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-550: 运行设置自定义输入框键入后未保存即谎报「设置 · 自定义」且按 Enter 不保存

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Run settings）与 `packages/bizsim-pack/src/client/surfaces/settings.mjs` 契约明确规定：输入框左下角 `SettingsEntry` 标签（`设置 · <pace>`）必须忠实反映下一次 H0 会实际读取到的磁盘配置，**绝不能声称文件里并不存在的节奏值**（"so it never claims a pace the file does not have"）。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI + 双重 Oracle 核验 `runtime/default-bsim-workspace/runs/_run-settings.json`）：
  1. 当前磁盘 `_run-settings.json` 为 `"pace": "auto", "pace_text": ""`。
  2. 在右侧栏 `BizSim Cockpit` → `设置` 中选中 `自定义`（`pace=custom`），在文本框输入 `3天出结论` 并按 **`Enter`**（不失焦）。
  3. 界面未发任何 `POST /bizsim/run-settings` 请求、状态栏无「已保存」、**磁盘 `_run-settings.json` 仍为 `"pace": "auto", "pace_text": ""`**；但输入框左下角 `SettingsEntry` 按钮却**立即显示 `设置 · 自定义`**（谎报了未落盘的草稿值）。若用户按 Enter 以为已生效并刷新/关闭/发起新推演，H0 实际读取的是 `auto` 而非 `custom`。

## 根因

- **Trigger**：用户在运行设置面板选择 `pace=custom` 并在自定义输入框键入非空文本（按 Enter 或尚未 blur 保存时）。
- **Mechanism**：
  1. `surfaces/settings.mjs`（`SettingsGroup`）的 `onChange` 立即调用 `change('pace_text', val, /* defer= */ true)` → `updateSettings(workspace, next)`，将未提交草稿写入 `settingsCache[workspace].settings`，但仅绑定了 `onBlur` 保存，既未处理 `onKeyDown` 的 `Enter` 键提交，也无显式保存触发。
  2. 同文件 `settingsEntryLabel(t, view)` 读取的是未落盘草稿 `view.settings.pace` / `view.settings.pace_text`（而非已落盘的 `view.persisted`），仅对空 `pace_text` 做了回退检查，导致只要用户输入了任意非空字符（尚未发起任何 `POST /bizsim/run-settings` 保存），`SettingsEntry` 就提前展示 `设置 · 自定义`，与磁盘真源 `_run-settings.json` 脱节。
- **Boundary**：已成功保存落盘后的 `custom`（`view.persisted.pace === 'custom'` 且非空 `pace_text`）必须显示 `设置 · 自定义`；读取失败 / 保存失败 / 语种同步失败时 `SettingsEntry` 的既有降级标签逻辑不得回归。
- **Falsifier**：选择 `pace=custom` 并输入 `3天出结论` 后（不失焦）检查 `SettingsEntry` 与磁盘文件：修复前标签为 `设置 · 自定义` 而磁盘仍为 `auto`；修复后未落盘前标签保持磁盘真实值（或按 Enter 真正触发 `POST /bizsim/run-settings` 落盘后再切换为 `设置 · 自定义`）。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`，确认 `runtime/default-bsim-workspace/runs/_run-settings.json` 中 `"pace": "auto"`。
2. 在浏览器打开 dev GUI，切到右栏 `BizSim Cockpit` → `设置` 标签页。
3. 点击 `节奏` 组的 `自定义` 选项，在出现的输入框键入 `3天出结论` 并按 `Enter`（保持输入框焦点，不触发 blur）。
4. 双重核验：
   - DOM：输入框左下角 `SettingsEntry` 显示 `设置 · 自定义`，表单底部无「已保存」提示。
   - 磁盘：`cat runtime/default-bsim-workspace/runs/_run-settings.json` 显示 `"pace": "auto", "pace_text": ""`（未写入）。

## 本该红的检查

- **断言缺口**：现有 `tests/contracts/cockpit-settings*.spec.mjs` 仅测试了 `pace=custom` 且 `pace_text=""` 时不显示 `设置 · 自定义`（`BUG-481`），未断言「键入非空 `pace_text` 但尚未完成 `POST /bizsim/run-settings`（或按 Enter）」时 `SettingsEntry` 与磁盘真源保持一致。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-558`, `BUG-571`, `BUG-553`, `BUG-561`, `BUG-568`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-550: settingsEntryLabel keeps persisted pace until POST succeeds and Enter commits non-empty custom draft
## 红绿证据

- 先红: AssertionError: settingsEntryLabel claimed Custom on uncommitted draft and lacked Enter submit
- 后绿: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-550 PASS
- 变异: `pnpm backlog:prove-red BUG-550-settings-custom-unsaved-draft-lies-and-enter-nosave`

```diff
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

- `packages/bizsim-pack/src/client/surfaces/settings.mjs`
- `packages/bizsim-pack/src/client/settings.mjs`
