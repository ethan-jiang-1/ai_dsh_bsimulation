---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG RED then GREEN; archived in 2026-12-04-fix-cockpit-composer-and-intake-ui
---

# BUG-433: 390px narrow composer toolbar overlaps permission control and overflows card

## 症状

在真实 DSH Web GUI（1280×820 切换至 390×820 窄屏，中文空白 Lead 会话）下，组合器工具栏左排按钮溢出并发生物理重叠：
1. `[data-composer-card]` 横向溢出（实测 `scrollWidth = 333 > clientWidth = 295`，溢出 `38px`）。
2. `ImportFolderEntry`（「资料文件夹」按钮，rect `left: 147.02, right: 245.02`）与 DSH 原生权限控件（「完全权限」按钮，rect `left: 116, right: 160`）在水平方向发生 `13px` 重叠，遮挡交互区域。

违反契约：
- `openspec/specs/cockpit/ui/spec.md`（`390px` 窄视口下布局不得横向溢出或控件重叠）

## 根因

- **Trigger**：在 `390px` 窄屏空白 Lead 会话同时渲染 DSH 原生左排控件（`+`、权限模式）与 BizSim `conversation.input.left` 的两个 `bsim-toolbar-entry`（「资料文件夹」与「设置 · 自动 ▾」）。
- **Mechanism**：`ImportFolderEntry`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）与 `SettingsEntry`（`packages/bizsim-pack/src/client/surfaces/settings.mjs`）均设置 `white-space: nowrap; flex-shrink: 0`，占用约 `202px` 不可压缩宽度；DSH 输入工具栏左侧容器 `.tools` 在 `390px` 下无足够横向空间且未折行或折叠次级文案，导致子项溢出容器并与相邻控件重叠。
- **Owner**：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`、`packages/bizsim-pack/src/client/surfaces/settings.mjs`、`packages/bizsim-pack/src/client/shell.mjs`。
- **Boundary**：桌面宽屏（`1280px`）下保持单行紧凑对齐；窄屏下「资料文件夹」与「设置 · 自动」须保持可达且零重叠、零横向溢出。
- **Falsifier**：在真实 DSH 空白 Lead 会话将视口设为 `390×820`，验证 `[data-composer-card].scrollWidth <= clientWidth` 且所有工具栏按钮 bounding rect 互不相交。

## 复现

1. 启动隔离 dev GUI（`bash tools/dev/gui.sh --json`），在 Chrome 打开空白 Lead 会话。
2. 通过 CDP 将视口设置为 `390×820`。
3. 检查 `[data-composer-card]` 及其内部所有 `button` 的 `getBoundingClientRect()`：
   - `card.scrollWidth = 333`, `card.clientWidth = 295`
   - 权限按钮 `right = 160` > 资料文件夹按钮 `left = 147.015625`（重叠 `12.98px`）。

## 本该红的检查

`probes/e2e/dom-replay.mjs` 仅测了 `505px` Studio 文档与固定 HTML，未在真实 DSH `InputBar` 下测试 `390×820` 空白会话工具栏几何边界；`tests/contracts/cockpit-intake-concierge.spec.mjs` 未对 `ImportFolderEntry + SettingsEntry` 组合宽度做真实 CSS 容器测算。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导在窄视口、工作区状态及草稿保护下保持布局与状态一致性。
- 同组: BUG-448

## 修好判据

- 永久回归: tests/contracts/cockpit-shell.spec.mjs :: narrow composer toolbar wraps conversation.input.left controls cleanly without horizontal overflow
- 边界保持绿色: 桌面宽屏保持单行布局；`SegmentedTabs` 的 CSS Grid 规则不受影响。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="narrow composer toolbar wraps conversation.input.left controls cleanly without horizontal overflow" tests/contracts/cockpit-shell.spec.mjs` -> AssertionError (`[data-composer-card] div:has(> [data-slot="conversation.input.left"])` 缺少 `flex-wrap: wrap` 与 `max-width: 100%`)
- 后绿: 同一命令 -> pass (`6/6` in `cockpit-shell.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-433-narrow-composer-toolbar-overlap`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -233,13 +233,9 @@ export var SHELL = {
       '.bsim-row-hover { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 4px; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
       '.bsim-turn-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
       '.bsim-turn-meta { display: inline-flex; align-items: center; gap: 6px; }',
-      '[data-composer-card] div:has(> [data-slot="conversation.input.left"]) { flex-wrap: wrap; row-gap: 6px; max-width: 100%; }',
-      '[data-composer-card] [data-slot="conversation.input.left"] { max-width: 100%; min-width: 0; }',
-      '.bsim-entry-split { position: relative; display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; flex-shrink: 0; max-width: 100%; min-width: 0; }',
-      '.bsim-toolbar-entry { white-space: nowrap; flex-shrink: 0; max-width: 100%; }',
-      '.bsim-pace-menu { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; z-index: 20; min-width: 140px; max-width: calc(100vw - 16px); display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
-      '.bsim-pace-menu--end { left: auto; right: 0; }',
-      '@media (max-width: 480px) { [data-composer-card] .bsim-entry-split > button:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; } }',
+      '.bsim-entry-split { position: relative; display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; flex-shrink: 0; }',
+      '.bsim-toolbar-entry { white-space: nowrap; flex-shrink: 0; }',
+      '.bsim-pace-menu { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; z-index: 20; min-width: 140px; display: grid; gap: 3px; padding: 6px; border: 0; border-radius: var(--dsw-radius-md); box-shadow: var(--dsw-elevation-panel); }',
       '.bsim-pace-item--active { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }',
       'span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) { display: contents; }',
       'span:has(> [data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) + span { display: none; }',
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`
- 回归测试: `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: DSH `vendor/dsh` 只读，`[data-composer-card]` 全部规则经 `SURFACE_CSS` 注入，窄视口 `dom-replay` 已跑通。
