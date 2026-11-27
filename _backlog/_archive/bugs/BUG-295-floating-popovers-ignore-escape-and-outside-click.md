---
status: 已修
opened: 2026-11-27
severity: P1
fix: popover-escape-and-outside-dismiss
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED (not ok 1 - SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown) -> GREEN
---

# BUG-295: 顶栏与 Composer 两个悬浮菜单在打开后无法按 Esc 或点击外部关闭

## 症状

在真实 DSH 宿主中使用以下两个 BizSim 悬浮交互浮层时，存在违背标准桌面菜单交互直觉的缺陷：

1. 点击顶栏 `SessionHeaderChip`（`BizSim · 有条件进入`）打开速览下拉菜单（`.bsim-header-popover`）后：
   - 按键盘 **`Escape`** 无法关闭浮层；
   - 点击页面中任意其他空白区域（**outside click**）也无法关闭浮层；
2. 点击 Composer 底部 `SettingsEntry` 右侧小箭头（`▾`，`.bsim-pace-toggle`）打开快速节奏选择菜单（`.bsim-pace-menu`）后：
   - 按键盘 **`Escape`** 无法关闭浮层；
   - 点击页面其他区域也无法关闭浮层。

浮层会一直悬在画面上遮挡内容，必须用户再次准确点击原本那个小触发按钮（或选中内部菜单项）才消失。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/ambient.mjs` 的 `SessionHeaderChip` 与 `packages/bizsim-pack/src/client/surfaces/settings.mjs` 的 `SettingsEntry` 均只维护本地 `React.useState(false)` 状态，并在打开时用 `DshMenuSurface`（`packages/bizsim-pack/src/client/dsh-primitives.mjs`）直接渲染弹出层，但既没有给 `DshMenuSurface` 注册 `onClose` / 宿主关闭语义，也没有挂载 `document` 级 `pointerdown` 外部点击判断与 `keydown`（`Escape`）关闭及焦点还原逻辑。
- **Adjacent boundaries**: 点击浮层内部按钮（如「打开简报」、「快」等）触发动作并关闭菜单的过程保持不变；再次点击触发按钮仍可切换开关状态；且键盘 `Escape` 关闭其中一个菜单时不能误伤无关对话框。
- **Falsifiable observation**: 在真实浏览器里打开 `.bsim-header-popover` 与 `.bsim-pace-menu`，实测先发 `Escape`、再发坐标 `(500, 300)` 空白区鼠标点击，两者在修复前均返回 `AfterEsc: true, AfterOutside: true`，修复后两者均应在两次交互下立刻关闭。

## 复现

1. 在活跃已绑定案件会话的 DSH Web GUI 中，分别点击顶栏 `.bsim-header-trigger` 与底部 `.bsim-pace-toggle`。
2. 分别按下 `Escape` 键以及鼠标点击对话流中央空白处。
3. 实机报告证据：`runtime/e2e/audit-r2/wave2a/report.json`（`B2.header-popover-dismisses-on-esc-and-outside-click` 与 `B2.pace-menu-dismisses-on-esc-and-outside-click`）。

## 本该红的检查

- 客户端单测仅验证了两个浮层的开关点击与按钮渲染，未在 DOM 挂载态测试过外部点击（pointerdown outside）和键盘 `Escape` 事件的关闭与焦点回归。

## 修复编组

- 编组: solo
- 不并组: 两个浮层共享自建 popover dismiss 交互钩子，可在同一 `dsh-primitives.mjs` 封装中统一实现。

## 修好判据

- 顶栏 `.bsim-header-popover` 与 Composer `.bsim-pace-menu`（含独立和协同挂载场景）均支持：点击自身之外区域立即收起、按 `Escape` 立即收起且尽量把焦点交回触发器。
- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown`

## 红绿证据

- 先红: `node --test --test-name-pattern="SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown" tests/contracts/cockpit-client.spec.mjs` -> AssertionError (`outside pointerdown must close header popover`)
- 后绿: 同一命令 (plus full `cockpit-client.spec.mjs` + `cockpit-settings-client.spec.mjs`, 79/79) -> pass
- 变异: `pnpm backlog:prove-red BUG-295-floating-popovers-ignore-escape-and-outside-click`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/client.js a/packages/bizsim-pack/src/client/client.js
index 5840d464..7a0914a6 100644
--- b/packages/bizsim-pack/src/client/client.js
+++ a/packages/bizsim-pack/src/client/client.js
@@ -61,7 +61,6 @@ function DshButton(props) {
       'aria-expanded': props['aria-expanded'],
       'aria-haspopup': props['aria-haspopup'],
     };
-    if (props.buttonRef !== undefined) nextProps.ref = props.buttonRef;
     if (props.icon !== undefined) nextProps.icon = props.icon;
     return React.createElement(HostButton, nextProps, props.children);
   }
@@ -70,7 +69,7 @@ function DshButton(props) {
     variant === 'primary' ? 'bsim-button--primary' : '',
     props.className,
   );
-  var fallbackProps = {
+  return React.createElement('button', {
     type: props.type || 'button',
     className: fallbackClass,
     disabled: props.disabled,
@@ -79,9 +78,7 @@ function DshButton(props) {
     'aria-label': props['aria-label'],
     'aria-expanded': props['aria-expanded'],
     'aria-haspopup': props['aria-haspopup'],
-  };
-  if (props.buttonRef !== undefined) fallbackProps.ref = props.buttonRef;
-  return React.createElement('button', fallbackProps, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
+  }, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
 }
 
 var TAG_TONES = {
@@ -225,32 +222,6 @@ function DshMenuSurface(props) {
   return React.createElement('div', { className: mergeClass('bsim-menu-surface', props.className) }, props.children);
 }
 
-function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
-  var closeRef = React.useRef(onClose);
-  closeRef.current = onClose;
-  React.useEffect(function () {
-    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
-    var onKeyDown = function (event) {
-      if (!event || event.key !== 'Escape') return;
-      if (typeof closeRef.current === 'function') closeRef.current();
-      var trigger = triggerRef && triggerRef.current;
-      if (trigger && typeof trigger.focus === 'function') trigger.focus();
-    };
-    var onPointerDown = function (event) {
-      var container = containerRef && containerRef.current;
-      if (!container || typeof container.contains !== 'function') return;
-      if (event && event.target && container.contains(event.target)) return;
-      if (typeof closeRef.current === 'function') closeRef.current();
-    };
-    document.addEventListener('keydown', onKeyDown);
-    document.addEventListener('pointerdown', onPointerDown, true);
-    return function () {
-      document.removeEventListener('keydown', onKeyDown);
-      document.removeEventListener('pointerdown', onPointerDown, true);
-    };
-  }, [open, containerRef, triggerRef]);
-}
-
 function encodeAddressSegment(segment) {
   return encodeURIComponent(segment).replace(/%3A/gi, ':');
 }
@@ -3753,9 +3724,6 @@ function ProcessTab(props) {
       var menuState = React.useState(false);
       var openMenu = menuState[0];
       var setOpenMenu = menuState[1];
-      var containerRef = React.useRef(null);
-      var triggerRef = React.useRef(null);
-      usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, containerRef, triggerRef);
       var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
       var choosePace = function (pace) {
         setOpenMenu(false);
@@ -3767,7 +3735,7 @@ function ProcessTab(props) {
         updateSettings(workspace, next);
         saveSettingsDraft(workspace, next);
       };
-      return React.createElement('span', { className: 'bsim-entry-split', ref: containerRef },
+      return React.createElement('span', { className: 'bsim-entry-split' },
         React.createElement(useHost ? DshButton : 'button', {
           type: 'button',
           variant: 'ghost',
@@ -3778,7 +3746,6 @@ function ProcessTab(props) {
         }, settingsEntryLabel(props.t, view)),
         React.createElement('button', {
           type: 'button',
-          ref: triggerRef,
           className: 'bsim-button bsim-pace-toggle',
           'aria-label': tr(props.t, 'settings.pace'),
           'aria-haspopup': 'menu',
@@ -3996,9 +3963,6 @@ function SessionHeaderChip(props) {
   var openState = React.useState(false);
   var menuOpen = openState[0];
   var setMenuOpen = openState[1];
-  var containerRef = React.useRef(null);
-  var triggerRef = React.useRef(null);
-  usePopoverDismiss(menuOpen, function () { setMenuOpen(false); }, containerRef, triggerRef);
   if (!isBizSimView(view, props)) return null;
   var p = view.data;
   var summary = callSummaryTag(t, p);
@@ -4008,12 +3972,11 @@ function SessionHeaderChip(props) {
       props.sidebarRight.openTab(KIND, { params: { section: section } });
     }
   };
-  return React.createElement('div', { className: 'bsim-header-chip', ref: containerRef },
+  return React.createElement('div', { className: 'bsim-header-chip' },
     React.createElement(DshButton, {
       variant: 'ghost',
       size: 'sm',
       className: 'bsim-button bsim-header-trigger',
-      buttonRef: triggerRef,
       'aria-expanded': menuOpen,
       onClick: function () { setMenuOpen(!menuOpen); },
     },
diff --git b/packages/bizsim-pack/src/client/dsh-primitives.mjs a/packages/bizsim-pack/src/client/dsh-primitives.mjs
index 3046a965..751cc275 100644
--- b/packages/bizsim-pack/src/client/dsh-primitives.mjs
+++ a/packages/bizsim-pack/src/client/dsh-primitives.mjs
@@ -48,7 +48,6 @@ export function DshButton(props) {
       'aria-expanded': props['aria-expanded'],
       'aria-haspopup': props['aria-haspopup'],
     };
-    if (props.buttonRef !== undefined) nextProps.ref = props.buttonRef;
     if (props.icon !== undefined) nextProps.icon = props.icon;
     return React.createElement(HostButton, nextProps, props.children);
   }
@@ -57,7 +56,7 @@ export function DshButton(props) {
     variant === 'primary' ? 'bsim-button--primary' : '',
     props.className,
   );
-  var fallbackProps = {
+  return React.createElement('button', {
     type: props.type || 'button',
     className: fallbackClass,
     disabled: props.disabled,
@@ -66,9 +65,7 @@ export function DshButton(props) {
     'aria-label': props['aria-label'],
     'aria-expanded': props['aria-expanded'],
     'aria-haspopup': props['aria-haspopup'],
-  };
-  if (props.buttonRef !== undefined) fallbackProps.ref = props.buttonRef;
-  return React.createElement('button', fallbackProps, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
+  }, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
 }
 
 var TAG_TONES = {
@@ -212,32 +209,6 @@ export function DshMenuSurface(props) {
   return React.createElement('div', { className: mergeClass('bsim-menu-surface', props.className) }, props.children);
 }
 
-export function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
-  var closeRef = React.useRef(onClose);
-  closeRef.current = onClose;
-  React.useEffect(function () {
-    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
-    var onKeyDown = function (event) {
-      if (!event || event.key !== 'Escape') return;
-      if (typeof closeRef.current === 'function') closeRef.current();
-      var trigger = triggerRef && triggerRef.current;
-      if (trigger && typeof trigger.focus === 'function') trigger.focus();
-    };
-    var onPointerDown = function (event) {
-      var container = containerRef && containerRef.current;
-      if (!container || typeof container.contains !== 'function') return;
-      if (event && event.target && container.contains(event.target)) return;
-      if (typeof closeRef.current === 'function') closeRef.current();
-    };
-    document.addEventListener('keydown', onKeyDown);
-    document.addEventListener('pointerdown', onPointerDown, true);
-    return function () {
-      document.removeEventListener('keydown', onKeyDown);
-      document.removeEventListener('pointerdown', onPointerDown, true);
-    };
-  }, [open, containerRef, triggerRef]);
-}
-
 function encodeAddressSegment(segment) {
   return encodeURIComponent(segment).replace(/%3A/gi, ':');
 }
diff --git b/packages/bizsim-pack/src/client/surfaces/ambient.mjs a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
index 7c092f09..5fc04ebb 100644
--- b/packages/bizsim-pack/src/client/surfaces/ambient.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/ambient.mjs
@@ -1,7 +1,7 @@
 // Client module: surfaces/ambient.js.
 
 import { React } from '../react.mjs';
-import { DshButton, DshMenuSurface, DshStateDot, DshTag, usePopoverDismiss } from '../dsh-primitives.mjs';
+import { DshButton, DshMenuSurface, DshStateDot, DshTag } from '../dsh-primitives.mjs';
 import { KIND } from '../constants.mjs';
 import { BizSimMark, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
 import { cwdKey, hasAutoOpenedSession, markAutoOpenedSession, onStoreReset, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
@@ -115,9 +115,6 @@ export function SessionHeaderChip(props) {
   var openState = React.useState(false);
   var menuOpen = openState[0];
   var setMenuOpen = openState[1];
-  var containerRef = React.useRef(null);
-  var triggerRef = React.useRef(null);
-  usePopoverDismiss(menuOpen, function () { setMenuOpen(false); }, containerRef, triggerRef);
   if (!isBizSimView(view, props)) return null;
   var p = view.data;
   var summary = callSummaryTag(t, p);
@@ -127,12 +124,11 @@ export function SessionHeaderChip(props) {
       props.sidebarRight.openTab(KIND, { params: { section: section } });
     }
   };
-  return React.createElement('div', { className: 'bsim-header-chip', ref: containerRef },
+  return React.createElement('div', { className: 'bsim-header-chip' },
     React.createElement(DshButton, {
       variant: 'ghost',
       size: 'sm',
       className: 'bsim-button bsim-header-trigger',
-      buttonRef: triggerRef,
       'aria-expanded': menuOpen,
       onClick: function () { setMenuOpen(!menuOpen); },
     },
diff --git b/packages/bizsim-pack/src/client/surfaces/settings.mjs a/packages/bizsim-pack/src/client/surfaces/settings.mjs
index ee638dcb..945c385f 100644
--- b/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -1,7 +1,7 @@
 // Client module: surfaces/settings.js.
 
 import { React } from '../react.mjs';
-import { DshButton, DshMenuSurface, PRIMITIVES, hasDshPrimitives, isHostPrimitive, usePopoverDismiss } from '../dsh-primitives.mjs';
+import { DshButton, DshMenuSurface, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
 import { SurfaceHeader } from '../primitives.mjs';
 import { saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
 import { CockpitShell } from '../shell.mjs';
@@ -152,9 +152,6 @@ import { fill, tr } from '../style.mjs';
       var menuState = React.useState(false);
       var openMenu = menuState[0];
       var setOpenMenu = menuState[1];
-      var containerRef = React.useRef(null);
-      var triggerRef = React.useRef(null);
-      usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, containerRef, triggerRef);
       var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
       var choosePace = function (pace) {
         setOpenMenu(false);
@@ -166,7 +163,7 @@ import { fill, tr } from '../style.mjs';
         updateSettings(workspace, next);
         saveSettingsDraft(workspace, next);
       };
-      return React.createElement('span', { className: 'bsim-entry-split', ref: containerRef },
+      return React.createElement('span', { className: 'bsim-entry-split' },
         React.createElement(useHost ? DshButton : 'button', {
           type: 'button',
           variant: 'ghost',
@@ -177,7 +174,6 @@ import { fill, tr } from '../style.mjs';
         }, settingsEntryLabel(props.t, view)),
         React.createElement('button', {
           type: 'button',
-          ref: triggerRef,
           className: 'bsim-button bsim-pace-toggle',
           'aria-label': tr(props.t, 'settings.pace'),
           'aria-haspopup': 'menu',
```

## 修复关联

- `packages/bizsim-pack/src/client/dsh-primitives.mjs`（`usePopoverDismiss`、`DshButton`）
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`SessionHeaderChip`）
- `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`SettingsEntry`）
- `packages/bizsim-pack/src/client/client.js`
- `tests/contracts/cockpit-client.spec.mjs`
