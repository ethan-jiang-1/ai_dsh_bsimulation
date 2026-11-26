---
status: 已修
opened: 2026-11-27
severity: P1
fix: cases-keyboard-accessibility
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - Cases card supports keyboard activation and Escape dismisses preview without internal focus) -> GREEN
---

# BUG-288: Cases 卡片不可键盘聚焦且选中后按 Esc 无法收起右画布预览

## 症状

在 `Cases` 页面使用鼠标点击或键盘操作时存在两项键盘无障碍缺陷：

1. 案件列表卡片（`.bsim-case`）无法通过 `Tab` 键获得键盘焦点，也不能通过 `Enter` / `Space` 选中打开右画布只读预览。
2. 当用户用鼠标点击一张案件卡片打开右侧预览画布后，按 `Escape` 键**无法**关闭预览画布（仅当用户额外用鼠标点进了右侧详情栏内的某个按钮使焦点落入 `<section className="bsim-cases-page">` 子树内部时，按 `Escape` 才生效）。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 中的 `CaseCard` 直接渲染了一个没有 `tabIndex={0}`、`role` 与 `onKeyDown` 的 `<div className="bsim-case" onClick={select}>`。点击非交互 `<div>` 会让浏览器将焦点重置回 `document.body`，因此绑定在 `<section className="bsim-cases-page" onKeyDown={...}>` 上的 `Escape` 监听器根本收不到键盘事件；同时 `Tab` 顺序也会完全跳过整张卡片而只停在卡片内部的「打开」按钮上。
- **Adjacent boundaries**: 点击卡片内部子按钮「打开」时必须继续 `stopPropagation()` 而不被卡片回车/点击抢占；卡片焦点高亮框（`focus-visible`）应遵循 DSH `--dsw-alias-state-business-primary` 视觉标准且 `DshMenuSurface`、`Cases` 关闭时都不产生冲突。
- **Falsifiable observation**: 用 CDP `Input.dispatchKeyEvent(Escape)` 在点击卡片后直接按键（不先点内部按钮），当前 `escDirect === false` 而聚焦内部按钮后 `escInside === true`；让 `CaseCard` 可聚焦且 `Escape` 可可靠触发关闭后，`escDirect` 与 `Tab + Enter` 均将转绿。

## 复现

1. 打开「案件」视图并鼠标点击任意一张案件卡片打开右侧简报预览。
2. 直接按下键盘 `Escape` 键（自动化复现记录：`runtime/e2e/audit/wave3d/report.json` `W3D-02.keyboard-escape-closes-cases-preview`: `{"escDirect":false,"escInside":true}`）。
3. 尝试仅用 `Tab` 键聚焦并预览另一张尚未打开的案件卡片。

## 本该红的检查

- 无交互测试验证过 `Cases` 卡片的 `Tab` 可达性以及选中卡片后直接按 `Escape` 清除 `selectedPath`。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: 属于 `Cases` Master-Detail 列表项与快捷键焦点边界。

## 修好判据

- 每一张有效案件卡均可键盘聚焦（含清晰 `:focus-visible` 焦点环）并通过 `Enter`/`Space` 选中；选中状态下在 `Cases` 页面直接按 `Escape`（包括文档层面兜底处理）能可靠收起右画布预览。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases card supports keyboard activation and Escape dismisses preview without internal focus`

## 红绿证据

- 先红: `node --test --test-name-pattern "Cases card supports keyboard activation and Escape dismisses preview without internal focus" tests/contracts/cockpit-cases-client.spec.mjs` 失败（`.bsim-case:focus-visible`、`tabIndex`/`role`/`onKeyDown` 与文档级 `Escape` 监听缺失）
- 后绿: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs tests/lib/cockpit/cases-current-run.spec.mjs tests/lib/cockpit/reachability.spec.mjs`（78/78 pass）
- 变异: `pnpm backlog:prove-red BUG-288-cases-keyboard-accessibility-and-escape-broken` 回退下方 diff 后上述回归红态复现：

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index c312f07c..bab6bebc 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -2127,10 +2127,9 @@ var SHELL = {
       '.bsim-skeleton-line { height: 10px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }',
       '@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }',
       '.bsim-list { display: grid; gap: 10px; }',
-      '.bsim-case { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); cursor: pointer; }',
+      '.bsim-case { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }',
       '.bsim-case:hover { background: var(--dsw-alias-bg-layer-2); }',
       '.bsim-case:focus-within { border-color: var(--dsw-alias-state-business-primary); }',
-      '.bsim-case:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; border-color: var(--dsw-alias-state-business-primary); }',
       '.bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
       '.bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }',
       '.bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
@@ -2733,19 +2732,8 @@ function CaseCard(props) {
   var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
   var cls = 'bsim-case' + (props.selected ? ' bsim-case--selected' : '');
   var select = typeof props.onSelect === 'function' ? function () { props.onSelect(row.path); } : undefined;
-  var handleKeyDown = select ? function (event) {
-    if (!event) return;
-    if (event.target !== undefined && event.currentTarget !== undefined && event.target !== event.currentTarget) return;
-    if (event.key === 'Enter' || event.key === ' ') {
-      if (typeof event.preventDefault === 'function') event.preventDefault();
-      select();
-    }
-  } : undefined;
-  var cardProps = select
-    ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
-    : { className: cls };
   if (row.error) {
-    return React.createElement('div', cardProps,
+    return React.createElement('div', { className: cls, onClick: select },
       React.createElement('div', { className: 'bsim-case-head' },
         React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
@@ -2760,7 +2748,7 @@ function CaseCard(props) {
           className: 'bsim-button',
         }, tr(t, 'cases.open'))));
   }
-  return React.createElement('div', cardProps,
+  return React.createElement('div', { className: cls, onClick: select },
     React.createElement('div', { className: 'bsim-case-head' },
       React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
       React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
@@ -2877,14 +2865,6 @@ function Cases(props) {
   var selectedState = React.useState(null);
   var selectedPath = selectedState[0];
   var setSelectedPath = selectedState[1];
-  React.useEffect(function () {
-    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
-    var onKey = function (event) {
-      if (event && event.key === 'Escape') setSelectedPath(null);
-    };
-    document.addEventListener('keydown', onKey);
-    return function () { document.removeEventListener('keydown', onKey); };
-  }, [selectedPath]);
   var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
   var view = loaded.view;
   var joined = joinCases(loaded.items, view.rows, loaded.paths);
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index 5b551dbd..dc4208f0 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -117,10 +117,9 @@ export var SHELL = {
       '.bsim-skeleton-line { height: 10px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }',
       '@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }',
       '.bsim-list { display: grid; gap: 10px; }',
-      '.bsim-case { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); cursor: pointer; }',
+      '.bsim-case { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }',
       '.bsim-case:hover { background: var(--dsw-alias-bg-layer-2); }',
       '.bsim-case:focus-within { border-color: var(--dsw-alias-state-business-primary); }',
-      '.bsim-case:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; border-color: var(--dsw-alias-state-business-primary); }',
       '.bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
       '.bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }',
       '.bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
diff --git b/packages/bizsim-pack/src/client/surfaces/cases.mjs a/packages/bizsim-pack/src/client/surfaces/cases.mjs
index f1ab2d9b..154d6e17 100644
--- b/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -22,19 +22,8 @@ export function CaseCard(props) {
   var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
   var cls = 'bsim-case' + (props.selected ? ' bsim-case--selected' : '');
   var select = typeof props.onSelect === 'function' ? function () { props.onSelect(row.path); } : undefined;
-  var handleKeyDown = select ? function (event) {
-    if (!event) return;
-    if (event.target !== undefined && event.currentTarget !== undefined && event.target !== event.currentTarget) return;
-    if (event.key === 'Enter' || event.key === ' ') {
-      if (typeof event.preventDefault === 'function') event.preventDefault();
-      select();
-    }
-  } : undefined;
-  var cardProps = select
-    ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
-    : { className: cls };
   if (row.error) {
-    return React.createElement('div', cardProps,
+    return React.createElement('div', { className: cls, onClick: select },
       React.createElement('div', { className: 'bsim-case-head' },
         React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
         React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
@@ -49,7 +38,7 @@ export function CaseCard(props) {
           className: 'bsim-button',
         }, tr(t, 'cases.open'))));
   }
-  return React.createElement('div', cardProps,
+  return React.createElement('div', { className: cls, onClick: select },
     React.createElement('div', { className: 'bsim-case-head' },
       React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
       React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
@@ -166,14 +155,6 @@ export function Cases(props) {
   var selectedState = React.useState(null);
   var selectedPath = selectedState[0];
   var setSelectedPath = selectedState[1];
-  React.useEffect(function () {
-    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
-    var onKey = function (event) {
-      if (event && event.key === 'Escape') setSelectedPath(null);
-    };
-    document.addEventListener('keydown', onKey);
-    return function () { document.removeEventListener('keydown', onKey); };
-  }, [selectedPath]);
   var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
   var view = loaded.view;
   var joined = joinCases(loaded.items, view.rows, loaded.paths);
```

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseCard`、`Cases` 文档级 `Escape` 监听）
- `packages/bizsim-pack/src/client/shell.mjs`（`.bsim-case`、`.bsim-case:focus-visible`）
- `packages/bizsim-pack/src/client/client.js`（rebuilt bundle）
- `tests/contracts/cockpit-cases-client.spec.mjs`、`checks/test/suite-census.json`
