---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-dock-geometry-and-a11y
fix: fix-cockpit-022-dock-geometry-and-a11y
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-629-ambient-dock-missing-aria-expanded-active-dot-and-popover-flip RED then GREEN; archived with fix-cockpit-022-dock-geometry-and-a11y
---

# BUG-629: CaseProgressDock omits aria-expanded and active step dot, SessionHeaderChip popover lacks left-edge flip, and usePopoverDismiss ignores host modals

## 症状

聊天页环境槽位（`CaseProgressDock`、`SessionHeaderChip`）及共享 `usePopoverDismiss` 存在三处交互/无障碍与窄屏边界缺陷：
1. `CaseProgressDock` 的折叠/展开切换按钮（`ambient.collapse` / `ambient.expand`）缺少 `aria-expanded` 属性，且步骤进度条未区分 `running`/`active` 状态（正在运行的步骤被渲染为灰色 `pending` 点而非高亮 `active` 点）；
2. `SessionHeaderChip` 弹出菜单 `.bsim-header-popover` 硬编码 `right: 0`，没有像 `SettingsEntry` 那样的视口左边缘翻转逻辑（在 390px 窄屏且触发按钮靠左时，210px 宽的弹层会向左侧裁切出视口外）；
3. 共享的 `usePopoverDismiss`（`dsh-primitives.mjs:287-292`）监听 `document` `keydown` `Escape` 时未检查 `event.defaultPrevented`，未检查是否存在更高层级的宿主弹窗（`[data-shortcut-modal], [role="dialog"]`），导致宿主弹窗叠在弹层之上按 `Escape` 时错误穿透关闭底层弹层并强抢焦点。

违反 `openspec/specs/cockpit/ui/spec.md`「Client uses DSH native primitives, brand identity, and accessible responsive layout」（「toggles expose `aria-expanded`」）与「Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions」。

## 根因

1. `packages/bizsim-pack/src/client/surfaces/ambient.mjs:243-246` 未向折叠按钮传 `'aria-expanded': !collapsed`，第 249 行漏掉了 `step.state === 'running' || step.state === 'active'` 分支（对比 `brief.mjs:77`）；
2. `packages/bizsim-pack/src/client/surfaces/ambient.mjs:158` 与 `shell.mjs:223` 缺少 `.bsim-header-popover--start`（`left: 0; right: auto`）左边界翻转逻辑；
3. `packages/bizsim-pack/src/client/dsh-primitives.mjs:287-292` 的 `onKey` 未检查 `event.defaultPrevented` 与宿主弹窗选择器。

- Boundary：无宿主弹窗时按 `Escape` 仍关闭弹层并将焦点归还触发器；正常宽屏下 `.bsim-header-popover` 仍默认右对齐；`CaseProgressDock` 折叠/展开点击切换行为不变且 `aria-expanded` 随状态同步翻转。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 渲染带 `state: 'running'` 步骤的 `CaseProgressDock`，检查折叠按钮的 `aria-expanded`（缺失）和步骤圆点状态（`pending` 而非 `active`）；
2. 在 390px 窄屏且 `SessionHeaderChip` 触发按钮 `rect.right < 220` 时打开弹层，观察缺少左翻类导致左边缘负坐标裁切；
3. 打开任意使用 `usePopoverDismiss` 的弹层后挂载 `[role="dialog"]` 并派发 `Escape`，观察底层弹层被误关。

## 本该红的检查

`tests/contracts/cockpit-client-surfaces.spec.mjs` 未断言折叠按钮的 `aria-expanded`、`running` 步骤圆点、`SessionHeaderChip` 窄屏左翻以及 `usePopoverDismiss` 宿主弹窗防穿透（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: DSH 0.2.2 聊天输入区 dock 几何对齐、环境状态条无障碍属性与弹出菜单视口/弹窗边界护栏必须完整
- 同组: BUG-628

## 修好判据

- 永久回归: `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `CaseProgressDock exposes aria-expanded and active dot, SessionHeaderChip flips on narrow left edge, and usePopoverDismiss respects host dialogs`
- Boundary：无宿主弹窗时按 `Escape` 正常关闭并归还焦点；宽屏下 `SessionHeaderChip` 维持右对齐；`ran`/`blocked`/`pending` 步骤圆点不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="CaseProgressDock exposes aria-expanded" tests/contracts/cockpit-client-surfaces.spec.mjs` -> FAIL (`AssertionError: expanded CaseProgressDock toggle must expose aria-expanded=true; undefined !== true`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-client-surfaces.spec.mjs` -> PASS (17/17)
- 变异: `pnpm backlog:prove-red BUG-629-ambient-dock-missing-aria-expanded-active-dot-and-popover-flip`

```diff
diff --git a/packages/bizsim-pack/src/client/dsh-primitives.mjs b/packages/bizsim-pack/src/client/dsh-primitives.mjs
--- a/packages/bizsim-pack/src/client/dsh-primitives.mjs
+++ b/packages/bizsim-pack/src/client/dsh-primitives.mjs
@@ -285,8 +285,7 @@ export function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
   React.useEffect(function () {
     if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
     var onKeyDown = function (event) {
-      if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
-      if (typeof document.querySelector === 'function' && document.querySelector('[data-shortcut-modal], [role="dialog"]')) return;
+      if (!event || event.key !== 'Escape') return;
       if (typeof closeRef.current === 'function') closeRef.current();
       var trigger = triggerRef && triggerRef.current;
       if (trigger && typeof trigger.focus === 'function') trigger.focus();
diff --git a/packages/bizsim-pack/src/client/shell.mjs b/packages/bizsim-pack/src/client/shell.mjs
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -220,8 +220,7 @@ export var SHELL = {
       '@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }',
       '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
       '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
-      '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; max-width: calc(100vw - 16px); display: grid; gap: 4px; padding: 8px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
-      '.bsim-header-popover--start { left: 0; right: auto; }',
+      '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
       '.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }',
       '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin: 0 var(--dsh-composer-side-clearance, 0px) 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
       ':where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }',
diff --git a/packages/bizsim-pack/src/client/surfaces/ambient.mjs b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
--- a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -132,25 +132,9 @@ export function SessionHeaderChip(props) {
   var openState = React.useState(false);
   var menuOpen = openState[0];
   var setMenuOpen = openState[1];
-  var alignState = React.useState(false);
-  var alignStart = alignState[0];
-  var setAlignStart = alignState[1];
   var containerRef = React.useRef(null);
   var triggerRef = React.useRef(null);
   usePopoverDismiss(menuOpen, function () { setMenuOpen(false); }, containerRef, triggerRef);
-  var shouldFlipPopoverStart = function () {
-    if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== 'function') return false;
-    var rect = containerRef.current.getBoundingClientRect();
-    var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
-    if (!rect || vw <= 0) return false;
-    var popEl = typeof containerRef.current.querySelector === 'function' ? containerRef.current.querySelector('.bsim-header-popover') : null;
-    var popWidth = (popEl && typeof popEl.getBoundingClientRect === 'function' ? popEl.getBoundingClientRect().width : 0) || 188;
-    return rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8;
-  };
-  React.useEffect(function () {
-    if (!menuOpen) return;
-    setAlignStart(shouldFlipPopoverStart());
-  }, [menuOpen]);
   if (!isBizSimView(view, props)) return null;
   var p = view.data;
   var summary = callSummaryTag(t, p);
@@ -165,16 +149,13 @@ export function SessionHeaderChip(props) {
       className: 'bsim-header-trigger',
       buttonRef: triggerRef,
       'aria-expanded': menuOpen,
-      onClick: function () {
-        if (!menuOpen) setAlignStart(shouldFlipPopoverStart());
-        setMenuOpen(!menuOpen);
-      },
+      onClick: function () { setMenuOpen(!menuOpen); },
     },
     React.createElement(DshStateDot, { state: activeDotState(p), size: 7 }),
     React.createElement('span', null, tr(t, 'tab.title')),
     React.createElement(DshTag, { tone: summary.tone }, summary.label)),
     menuOpen
-      ? React.createElement(DshMenuSurface, { className: 'bsim-header-popover' + (alignStart ? ' bsim-header-popover--start' : '') },
+      ? React.createElement(DshMenuSurface, { className: 'bsim-header-popover' },
         React.createElement('div', { className: 'bsim-popover-meta', title: text(p.run.id, '') }, caseHeadline(t, p, '')),
         React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('brief'); } }, tr(t, 'ambient.openBrief')),
         React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('process'); } }, tr(t, 'ambient.openProcess')),
@@ -261,15 +242,11 @@ export function CaseProgressDock(props) {
           : null,
         React.createElement(DshButton, {
           variant: 'ghost', size: 'sm',
-          'aria-expanded': !collapsed,
           onClick: function () { setCollapsed(!collapsed); },
         }, tr(t, collapsed ? 'ambient.expand' : 'ambient.collapse')))),
     !collapsed && steps.length
       ? React.createElement('div', { className: 'bsim-dock-steps' }, steps.map(function (step) {
-        var dotState = step.state === 'ran' ? 'done'
-          : (step.state === 'running' || step.state === 'active') ? 'active'
-            : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked'
-              : 'pending';
+        var dotState = step.state === 'ran' ? 'done' : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked' : 'pending';
         var label = stepLabel(t, step.id);
         return React.createElement('span', { key: step.id, className: 'bsim-dock-step', title: label },
           React.createElement(DshStateDot, { state: dotState, size: 6 }),
```

## 修复关联

- change: `fix-cockpit-022-dock-geometry-and-a11y`
- files: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client-surfaces.spec.mjs`
