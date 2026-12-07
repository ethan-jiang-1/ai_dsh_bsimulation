---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-dsh-022-cockpit-round3
family: cockpit-022-narrow-popovers-settings-and-a11y
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red RED -> GREEN passed; verified in 2026-12-07-fix-dsh-022-cockpit-round3 (whole-client + Chrome DOM replay + host specs).
---

# BUG-638: SettingsTab retains abandoned empty custom draft in cache, showing sticky error and blocking cross-tab sync

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 的「推演设置」（`SettingsTab`）中：
1. 用户点选「自定义」（`custom`）但未输入文字、也不失焦输入框，直接点击「← 返回简报」（或关闭右侧栏 / 切走标签）放弃编辑；
2. 客户端 `settingsCache[workspace].settings` 永久残留未落盘的 `{ pace: 'custom', pace_text: '' }`：用户再次打开设置面板时，即使磁盘 `_run-settings.json` 仍是 `"auto"`，界面却长期高亮「自定义」并持续显示红字错误「自定义需要写出要求，空着不会保存」；
3. 由于 `settings.mjs` 中 `hasPendingCustomDraft(current)` 持续返回 `true`，跨标签页设置同步（`attachCrossTabSync`）从此对该工作区永久锁定失效；此外点选 `custom` 后的非自定义预设时，乐观本地状态未立即清空旧 `*_text`。

违反 `openspec/specs/cockpit/ui/spec.md`「Client uses DSH native primitives, brand identity, and accessible responsive layout」与 `openspec/specs/cockpit/projection/spec.md`「Run settings validate, serialize, persist per workspace, and resolve to posture」。

## 根因

- Trigger：在 `SettingsTab` 选中任意字段的 `custom`（为空）后不输入、不触发 `onBlur` 即卸载组件。
- Mechanism：`packages/bizsim-pack/src/client/surfaces/settings.mjs`（`SettingsTab`）依赖 `onBlur` 调用 `revertSettingsField`，卸载时没有清理未保存的空 `custom` 草稿；且 `change(field, value, defer)` 切换到非自定义值时未清理本地乐观对象上的 `baseField + '_text'`。
- Owner：`packages/bizsim-pack/src/client/settings.mjs`（新增 `revertPendingCustomDrafts`）与 `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`SettingsTab` 卸载清理）。
- Boundary：`SettingsTab` 保持挂载期间编辑 `custom` 时仍保留输入框与实时校验提示；已成功落盘的非空自定义设置（`persisted[field] === 'custom'` 且非空）在卸载时绝不被回退；正在 `saving` 中的写请求不被清理误伤。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 打开 `SettingsTab`，点击 `pace: custom` 后不聚焦/不输入文字，直接点击「← 返回简报」卸载 `SettingsTab`；
2. 重新打开 `SettingsTab`，观察面板仍选中「自定义」并显示红色报错，且 `subscribeSettings` 跨标签同步被 `hasPendingCustomDraft` 永久阻塞。

## 本该红的检查

`tests/contracts/dsh-whole-client.vitest.ts` 未覆盖 `SettingsTab` 点选 `custom` 后未 `onBlur` 即卸载再重开时的草稿清理与跨标签同步恢复（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: 窄屏浮层、表单草稿收口与交互控件语义必须在响应式视口、视图切换和可访问性边界下保持自洽与不溢出
- 同组: BUG-637, BUG-639

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: SettingsTab reverts abandoned empty custom draft on unmount and restores cross-tab sync
- Boundary：挂载期主动编辑空自定义项时校验红字正常保留；已持久化非空自定义项卸载后再打开保持不变。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "SettingsTab reverts abandoned empty custom draft on unmount and restores cross-tab sync" tests/contracts/dsh-whole-client.vitest.ts` -> FAIL (abandoned empty `custom` draft persists on unmount and locks cross-tab sync)
- 后绿: 同一 Vitest 命令 -> PASS
- 变异: `pnpm backlog:prove-red BUG-638-settings-custom-draft-sticks-error-and-locks-cross-tab-sync`

```diff
--- a/packages/bizsim-pack/src/client/settings.mjs
+++ b/packages/bizsim-pack/src/client/settings.mjs
@@ -203,22 +203,6 @@ export { SETTINGS_FIELDS, persistedFieldValue, settingsForSave, settingsLocalePa
       next[field + '_text'] = restored.text;
       updateSettings(workspace, next);
     }
-    export function revertPendingCustomDrafts(workspace) {
-      var key = normalizePath(workspace);
-      var current = key ? settingsCache[key] : null;
-      if (!current || !current.settings || current.saving) return;
-      var changed = false;
-      var next = Object.assign({}, current.settings, {});
-      for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
-        var field = SETTINGS_FIELDS[i];
-        if (next[field] !== 'custom' || String(next[field + '_text'] || '').trim() !== '') continue;
-        var restored = persistedFieldValue(current.persisted, field);
-        next[field] = restored.value;
-        next[field + '_text'] = restored.text;
-        changed = true;
-      }
-      if (changed) updateSettings(workspace, next);
-    }
     export function saveSettingsDraft(workspace, draft, patch) {
       var current = settingsEntry(workspace);
       if (!current) return Promise.resolve(null);
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -4,7 +4,7 @@ import { React } from '../react.mjs';
 import { DshButton, DshInput, DshMenuSurface, usePopoverDismiss } from '../dsh-primitives.mjs';
 import { useDefaultWorkspaceName } from '../helpers.mjs';
 import { SurfaceHeader } from '../primitives.mjs';
-import { loadSettings, revertPendingCustomDrafts, revertSettingsField, saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
+import { loadSettings, revertSettingsField, saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
 import { usePassiveProjection } from '../store.mjs';
 import { CockpitShell } from '../shell.mjs';
 import { fill, tr } from '../style.mjs';
@@ -130,19 +130,11 @@ import { fill, tr } from '../style.mjs';
       var view = useRunSettings(workspace, locale);
       var settings = view.settings;
 
-      React.useEffect(function () {
-        return function () {
-          if (workspace) revertPendingCustomDrafts(workspace);
-        };
-      }, [workspace]);
-
       var save = function (next, patch) { saveSettingsDraft(workspace, next, patch); };
       var revert = function (field) { revertSettingsField(workspace, field); };
       var change = function (field, value, defer) {
         var next = Object.assign({}, settings || {}, {});
-        var baseField = field.replace(/_text$/, '');
         next[field] = value;
-        if (!defer && value !== 'custom') next[baseField + '_text'] = '';
         updateSettings(workspace, next);
         if (defer) return;
         // Selecting custom opens the requirement field; nothing is saved until
@@ -150,6 +142,7 @@ import { fill, tr } from '../style.mjs';
         // persisted value).
         if (value === 'custom') return;
         var patch = {};
+        var baseField = field.replace(/_text$/, '');
         patch[baseField] = value;
         patch[baseField + '_text'] = '';
         save(next, patch);
```

## 修复关联

- change: `fix-dsh-022-cockpit-round3`
- files: `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
