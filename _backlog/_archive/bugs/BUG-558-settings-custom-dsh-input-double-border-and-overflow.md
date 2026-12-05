---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-intake-settings-watcher-and-cases-sync
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:d56fe3ad-ab2d-492c-99ca-83314976d452
review_note: backlog:prove-red BUG-558-settings-custom-dsh-input-double-border-and-overflow RED -> GREEN; subagent:d56fe3ad PASS
---

# BUG-558: 运行设置自定义 DshInput 嵌套双层边框与 padding 导致内层 input 溢出 32px 容器并出现双框

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout"）要求客户端原生复用 DSH `Input` 原语且视觉无嵌套破坏与几何裁切。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI，实测运行设置面板「自定义」文本框计算几何）：
  - 在右栏 `BizSim Cockpit` → `设置` 点击 `自定义`（`pace` / `evidence` / `output` 任意一组），文本框渲染出明显畸形的「框中套框」并伴随上下裁切：
    - 外层 `<span class="_wrap_14sgc_1 bsim-input">`：`height: 32px`，`border: 1px solid rgba(0, 0, 0, 0.1)`，`padding: 6px 10px`（可用内容高度仅 `18px`）。
    - 内层 `<input class="_input_14sgc_25">`：`height: 31.39px`（直接撑爆 `18px` 内部高度！），且再次叠加上 `border: 1px solid rgba(0, 0, 0, 0.1)` 与 `padding: 6px 8px`。

## 根因

- **Trigger**：用户在运行设置面板选择任一分组（`档位` / `证据` / `交付`）的 `自定义` 选项，挂载 `DshInput`。
- **Mechanism**：DSH 原生 `Input`（`vendor/dsh/packages/client/ui-primitives/src/Input.tsx` + `Input.module.css`）外层渲染自带 `height: 32px; border: 0.5px solid ...; padding: 0 8px` 的 `<span className={clsx(css.wrap, className)}>`, 内层为无边框 `<input className={css.input}>`。但 `surfaces/settings.mjs:70-73` 给 `DshInput` 传入 `className: 'bsim-input'`（外层 span 叠了 `.bsim-input` 的 `padding: 6px 10px`），同时 `shell.mjs:193` 的宽泛后代选择器 `.bsim-field input { border: 0.5px solid ...; padding: 6px 8px; }` 穿透命中了内层原生 `<input>`，导致内外两层各带一套边框与 padding，内层 `31.4px` 溢出外层 `32px` 盒模型。
- **Boundary**：无原语环境下的纯 `<input className="bsim-input">` fallback 仍需保留正常边框与内边距；`Cases` 搜索框中的 `DshInput` 不受负面影响。
- **Falsifier**：在真实 DSH 浏览器打开 `BizSim Cockpit` → `设置` → 点击 `自定义`，检查 `.bsim-field` 内 `<input>` 的计算样式与几何：修复前内层 `<input>` 有 `1px` 边框且高度 `31.39px` 超过外层可用内容高 `18px`；修复后内层 `<input>` 无多余边框（`0px`）、不溢出外层 `32px` 容器，视觉单框对齐。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 浏览器打开 dev GUI → 右栏 `BizSim Cockpit` → `设置` → 点击 `档位` 组的 `自定义`。
3. 检查 DOM 计算样式与 `getBoundingClientRect()`：
   - 外层 `span._wrap_14sgc_1.bsim-input`：`height=32, border="1px solid rgba(0, 0, 0, 0.1)", padding="6px 10px"`。
   - 内层 `input._input_14sgc_25`：`height=31.39, border="1px solid rgba(0, 0, 0, 0.1)", padding="6px 8px"`。

## 本该红的检查

- **入口 / 空间缺口**：`probes/e2e/dom-replay.mjs` 的 DOM 几何测试未渲染运行设置自定义输入框，也未在真实 DSH `Input` 原语结构下断言嵌套边框与子元素溢出。

## 修复编组

- 编组: carried
- 共同契约: `openspec/specs/cockpit/ui/spec.md` & `openspec/specs/cockpit/projection/spec.md`（settings disk truth, DSH Input primitives, picker bridge & picking guard, ready recommendation & passive cache refresh, depth-0 case watcher；`openspec/rejected/cockpit.md` checked: R-037..R-046）
- 同组: `BUG-550`, `BUG-571`, `BUG-553`, `BUG-561`, `BUG-568`, `BUG-573`, `BUG-555`
- 说明: 统一收入 `fix-intake-settings-watcher-and-cases-sync` 处理客户端状态同步、原生原语/选择器与实时监听问题。
## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-558: SettingsTab custom DshInput omits bsim-input double padding and shell CSS scopes border to input.bsim-input
## 红绿证据

- 先红: AssertionError: bare .bsim-field input CSS matched inner input and DshInput carried bsim-input class
- 后绿: tests/contracts/cockpit-settings-client.spec.mjs :: BUG-558 PASS
- 变异: `pnpm backlog:prove-red BUG-558-settings-custom-dsh-input-double-border-and-overflow`

```diff
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index 69f8b2de..1ca813d0 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -192,3 +192,3 @@ export var SHELL = {
       '.bsim-choice-check { flex-shrink: 0; font-size: 12px; font-weight: 600; color: var(--dsw-alias-state-business-primary); }',
-      '.bsim-field input.bsim-input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 8px; }',
+      '.bsim-field input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 8px; }',
       '.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }',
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
- `packages/bizsim-pack/src/client/shell.mjs`
- `vendor/dsh/packages/client/ui-primitives/src/Input.tsx`
