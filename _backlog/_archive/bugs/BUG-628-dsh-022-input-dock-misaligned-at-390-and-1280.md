---
status: 已修
opened: 2026-12-07
severity: P1
family: cockpit-022-dock-geometry-and-a11y
fix: fix-cockpit-022-dock-geometry-and-a11y
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-628-dsh-022-input-dock-misaligned-at-390-and-1280 RED then GREEN; archived with fix-cockpit-022-dock-geometry-and-a11y
---

# BUG-628: DSH 0.2.2 conversation.input.dock QuickstartDock and CaseProgressDock ignore composer dock inset and slam viewport edge

## 症状

在 DSH `0.2.2-rc.5` 实时 Chrome 中（同时在 `390×820` 窄屏与 `1280×800` 桌面端复现并截图取证）：
1. 空白会话 Hero 的 `QuickstartDock`（`.bsim-intake-strip` / `.bsim-v7-card`）在 `390×820` 下几何为 `left: 0, right: 383, width: 383`，文字与卡片直接紧贴视口左边缘，而正下方的 DSH 0.2.2 `[data-composer-card]` 位于 `left: 16, right: 367, width: 351`（宽度差 32px，肉眼明显错位）；
2. 已绑定/只读会话的 `CaseProgressDock`（`.bsim-dock`）在 `390×820` 下同样为 `left: 0, right: 383, width: 383`（而 `[data-composer-card]` 为 `left: 16, right: 367, width: 351`），在 `1280×800` 下卡片左右两侧也各突出于输入框圆角卡片 16px。

违反 `openspec/specs/cockpit/ui/spec.md`「Client uses DSH native primitives, brand identity, and accessible responsive layout」的响应式布局与 DSH 原生对齐契约。

## 根因

DSH `0.2.2` 在 `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/InputBar.module.css` 中将左右留白变量 `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset` 交给 `conversation.input.dock` 槽位内容自行内缩（参考 DSH 原生 `QueueDock.module.css`：`padding: 0 var(--dsh-composer-dock-inset)`）。
而 `packages/bizsim-pack/src/client/shell.mjs` 中：
- `.bsim-intake-strip` 显式设置了 `padding: 0;`（第 254 行）；
- `.bsim-dock` 仅设了 `margin: 0 0 8px;` 而无左右内缩留白（第 218 行），导致两个 dock 组件在 DSH `0.2.2` 中直接撑满外层轨道并撞到视口左边缘/外溢于输入框两侧。

- Boundary：在旧版无 `--dsh-composer-dock-inset` 变量的环境（或独立单测）下优雅回退（默认 `0` 或安全内缩不引起负宽度/溢出）；在 DSH `0.2.2` 真实页面中（390px 与 1280px）`.bsim-intake-strip` 与 `.bsim-dock` 的左右边界与 `[data-composer-card]` 对齐且无水平滚动溢出。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 启动 DSH `0.2.2` Web UI，进入空白会话（查看 `.bsim-intake-strip`）与绑定案件会话（查看 `.bsim-dock`）；
2. 分别在 `390×820` 与 `1280×800` 下测量 `getBoundingClientRect()`：`.bsim-intake-strip` / `.bsim-dock` 为 `left: 0, width: 383`，而 `[data-composer-card]` 为 `left: 16, width: 351`。

## 本该红的检查

`probes/e2e/dom-replay.mjs` 与 `tests/contracts/cockpit-surface.spec.mjs` 仅检查横向滚动溢出与 Hero wrap，未断言 `conversation.input.dock` 样式消费 `--dsh-composer-dock-inset` / 与 composer 同列对齐（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: DSH 0.2.2 聊天输入区 dock 几何对齐、环境状态条无障碍属性与弹出菜单视口/弹窗边界护栏必须完整
- 同组: BUG-629

## 修好判据

- 永久回归: `tests/contracts/cockpit-surface.spec.mjs` :: `SURFACE_CSS aligns QuickstartDock and CaseProgressDock with DSH 0.2.2 --dsh-composer-side-clearance`
- Boundary：390px 与 1280px 下 `pnpm test:page` 与实时 Chrome 测量中 `.bsim-intake-strip` / `.bsim-dock` 与 `[data-composer-card]` 左右对齐（误差 <= 2px）且无横向溢出。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="SURFACE_CSS aligns QuickstartDock" tests/contracts/cockpit-surface.spec.mjs` -> FAIL (`AssertionError: .bsim-intake-strip must inset horizontally by --dsh-composer-side-clearance`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-surface.spec.mjs` -> PASS (12/12)
- 变异: `pnpm backlog:prove-red BUG-628-dsh-022-input-dock-misaligned-at-390-and-1280`

```diff
diff --git a/packages/bizsim-pack/src/client/shell.mjs b/packages/bizsim-pack/src/client/shell.mjs
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -224,6 +224,6 @@ export var SHELL = {
       '.bsim-header-popover--start { left: 0; right: auto; }',
       '.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }',
-      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin: 0 var(--dsh-composer-side-clearance, 0px) 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
+      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
       ':where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }',
       '.bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
       '.bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }',
@@ -252,8 +252,8 @@ export var SHELL = {
       '.bsim-hero-brand-badge { align-self: flex-start; margin-top: 2px; padding: 1px 7px 0; border: 0.5px solid var(--dsw-alias-interactive-bg-hover); border-radius: 999px; corner-shape: round; background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-label-primary-bluish); font-family: var(--ds-font-family-code); font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }',
       '.bsim-hero-brand-subtitle { text-align: center; text-wrap: balance; font-size: 13px; line-height: 1.5; font-weight: 400; color: var(--dsw-alias-label-secondary); max-width: 560px; }',
       '.bsim-dock-title--nowrap { flex-wrap: wrap; white-space: nowrap; }',
-      '.bsim-intake-strip { display: grid; gap: 8px; box-sizing: border-box; padding: 0 var(--dsh-composer-side-clearance, 0px); margin-bottom: 10px; border: 0; background: transparent; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
-      '.bsim-intake-strip--cue-only { border: 0; background: transparent; }',
+      '.bsim-intake-strip { display: grid; gap: 8px; padding: 0; margin-bottom: 10px; border: 0; background: transparent; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
+      '.bsim-intake-strip--cue-only { border: 0; padding: 0; background: transparent; }',
       '.bsim-v7-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 22px; }',
       '.bsim-v7-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
       '.bsim-v7-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }',
```

## 修复关联

- change: `fix-cockpit-022-dock-geometry-and-a11y`
- files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-surface.spec.mjs`
