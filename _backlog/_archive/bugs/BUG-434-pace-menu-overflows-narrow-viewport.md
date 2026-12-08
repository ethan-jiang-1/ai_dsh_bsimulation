---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG RED then GREEN; archived in 2026-12-04-fix-cockpit-composer-and-intake-ui
---

# BUG-434: Composer SettingsEntry pace menu overflows right edge of 390px viewport

## 症状

在 `390×820` 窄屏空白 Lead 会话中点击输入栏「设置 · 自动」旁的 `▾` 按钮展开快速档位菜单（`.bsim-pace-menu`）时，弹出菜单向右超出视口右边界（实测菜单 `left = 253.02, width = 152, right = 405.02 > innerWidth 390`），右侧 `15px` 被视口裁切。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（`390px` 视口下悬浮弹出层与页面布局保持零横向溢出）

## 根因

- **Trigger**：在 `390px` 窄视口打开 `.bsim-entry-split` 内的 `.bsim-pace-menu` 弹出菜单。
- **Mechanism**：`packages/bizsim-pack/src/client/shell.mjs` `.bsim-pace-menu` 硬编码 `left: 0; min-width: 140px;`，而 `SettingsEntry` 在工具栏靠右侧（`left ≈ 253px`），导致向左对齐展开的菜单超出 `390px` 右边界。
- **Owner**：`packages/bizsim-pack/src/client/shell.mjs`（`.bsim-pace-menu`）、`packages/bizsim-pack/src/client/surfaces/settings.mjs`。
- **Boundary**：桌面端与窄屏端弹出菜单均必须完整落在视口内，且按 `Escape` 或外部点击可关闭。
- **Falsifier**：`390×820` 视口下点击 `.bsim-pace-toggle` 后，`.bsim-pace-menu` 的 `getBoundingClientRect().right <= window.innerWidth`。

## 复现

1. 启动隔离 dev GUI 并以 Chrome `390×820` 视口打开空白 Lead 会话。
2. 点击 `.bsim-pace-toggle`（`▾`）。
3. 读取 `.bsim-pace-menu.getBoundingClientRect()`：`{ left: 253.015625, width: 152, right: 405.015625 }`，超出 `390px` 视口。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导在窄视口、工作区状态及草稿保护下保持布局与状态一致性。
- 同组: BUG-448

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge
- 边界保持绿色: 按钮靠左时弹出菜单保持 `left: 0` 左对齐，`Escape` 和外部点击仍可关闭菜单。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge" tests/contracts/cockpit-settings-client.spec.mjs` -> AssertionError (`actual: 'bsim-pace-menu'`, 缺少 `bsim-pace-menu--end`)
- 后绿: 同一命令 -> pass (`41/41` in `cockpit-settings-client.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-434-pace-menu-overflows-narrow-viewport`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -202,25 +195,9 @@ import { fill, tr } from '../style.mjs';
       var menuState = React.useState(false);
       var openMenu = menuState[0];
       var setOpenMenu = menuState[1];
-      var alignState = React.useState(false);
-      var alignMenuEnd = alignState[0];
-      var setAlignMenuEnd = alignState[1];
       var containerRef = React.useRef(null);
       var triggerRef = React.useRef(null);
       usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, containerRef, triggerRef);
-      var shouldFlipMenuEnd = function () {
-        if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== 'function') return false;
-        var rect = containerRef.current.getBoundingClientRect();
-        var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
-        if (!rect || vw <= 0) return false;
-        var menuEl = typeof containerRef.current.querySelector === 'function' ? containerRef.current.querySelector('.bsim-pace-menu') : null;
-        var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === 'function' ? menuEl.getBoundingClientRect().width : 0) || 160;
-        return rect.left + menuWidth > vw - 8 && rect.right - menuWidth >= 8;
-      };
-      React.useEffect(function () {
-        if (!openMenu) return;
-        setAlignMenuEnd(shouldFlipMenuEnd());
-      }, [openMenu]);
       var choosePace = function (pace) {
         setOpenMenu(false);
         if (!workspace || (view && view.unavailable)) {
@@ -248,13 +225,10 @@ import { fill, tr } from '../style.mjs';
           'aria-label': tr(props.t, 'settings.pace'),
           'aria-haspopup': 'menu',
           'aria-expanded': openMenu,
-          onClick: function () {
-            if (!openMenu) setAlignMenuEnd(shouldFlipMenuEnd());
-            setOpenMenu(!openMenu);
-          },
+          onClick: function () { setOpenMenu(!openMenu); },
         }, '▾'),
         openMenu
-          ? React.createElement(DshMenuSurface, { className: 'bsim-pace-menu' + (alignMenuEnd ? ' bsim-pace-menu--end' : '') },
+          ? React.createElement(DshMenuSurface, { className: 'bsim-pace-menu' },
             ['auto', 'fast', 'medium', 'slow'].map(function (pace) {
               var active = view && view.settings && view.settings.pace === pace;
               return React.createElement(DshButton, {
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`
- 回归测试: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: `bsim-header-popover` 已使用 `right: 0`；`.bsim-pace-menu` 同时增加 `max-width: calc(100vw - 16px)` 与动态 `.bsim-pace-menu--end` 右对齐翻转。
