---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-chrome-and-responsive-purification
family: cockpit-022-chrome-and-responsive-purification
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-610-hero-options-clip-and-overflow-at-390px RED then GREEN; Hero workspace row wraps cleanly at 390x820 with zero overflow in whole-client and live Chrome
---

# BUG-610: HeroOptionsEntry overflows and clips pace button off-screen at 390px viewport

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Client uses DSH native primitives, brand identity, and accessible responsive layout` 与 `Blank Lead Quickstart dock and case document actions stay scoped and draft-only`）要求空白 Lead 首屏与 `HeroOptionsEntry` 在 `390×820` 窄屏视口下保持无溢出、无裁切且全部控件可达。
- **实际表现**：在 `390×820` 移动端视口且工作区存在历史案件（`casesCount > 0`）时，空白 Lead 首屏的工作区行内 `HeroOptionsEntry`（`历史案件 (10) ↗` + `推演节奏：自动`，宽 `216px`）与左侧工作区按钮（宽 `204px`）排在同一不换行 Flex 行中，导致右侧「推演节奏：自动」按钮向右越出视口 `54px`（实测 `rect.right = 444 > 390`）被截断不可达，并在 Hero 滚动容器底部产生横向滚动条。

## 根因

- **Trigger**：用户在 `390×820` 移动端或窄分栏视口下打开已有历史案件的空白 Lead 首屏。
- **Mechanism**：DSH `0.2.2` 的 `ConversationRoot.module.css` 将包裹 `conversation.hero.options` 的 `.heroWorkspaceRow` 定义为 `display: flex`（默认 `flex-wrap: nowrap`），并将其子容器 `.heroOptions` 定义为 `flex: none; margin-left: auto`。`packages/bizsim-pack/src/client/shell.mjs` 仅给内层 `.bsim-hero-options` 设置了 `flex-wrap: wrap`，未通过作用域锚定的语义 CSS 允许包含 `.bsim-hero-options` 的宿主 `.heroWorkspaceRow` 换行及 `.heroOptions` 收缩，导致两颗按钮整体被顶出 `390px` 视口右边界。
- **Boundary**：宽屏桌面（`1280×800`）下工作区按钮与右侧 `HeroOptionsEntry` 保持单行左右对齐；不含 `.bsim-hero-options` 的非 BizSim 会话行不受该 `:has(...)` 规则影响；不使用 `:nth-child`、不改动 `vendor/dsh`（守 `R-001`、`R-042`）。
- **Falsifier**：在挂接真实 DSH `0.2.2` `ui-conversation` Hero 骨架与 `SURFACE_CSS` 的 `dsh-whole-client.vitest.ts` 测试中，挂载带 `casesCount > 0` 的 `HeroOptionsEntry` 并检验包裹 `.bsim-hero-options` 的宿主 `.heroWorkspaceRow` 计算样式 `flexWrap === 'wrap'` 且 `.heroOptions` 具备 `maxWidth === '100%'`（同时在真实 `390×820` 无头 Chrome 复测 `heroOptsRect.right <= 390`）；撤回作用域换行 CSS 规则时断言必红。

## 复现

1. 启动隔离 `0.2.2` 开发 Web UI（工作区已有 `>= 1` 个历史案件）；
2. 将浏览器视口设为 `390×820` 打开空白 Lead 会话；
3. 观察工作区选择行右侧，`推演节奏：自动` 按钮向右截断超出视口（`document.querySelector('.bsim-hero-options').getBoundingClientRect().right === 444 > 390`），且 Hero 容器底部出现横向滚动条。
4. 确定性无浏览器复现：`pnpm test:client:whole` 中的永久回归用例 `SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports`。

## 本该红的检查

- **入口 + 断言缺口**：`probes/e2e/dom-replay.mjs` 独立渲染 `QuickstartDock` 而未嵌套在 DSH `0.2.2` 真实 `.heroWorkspaceRow` + `.heroOptions` 容器中，且仅检查 `documentElement.scrollWidth`（被内层滚动容器掩盖），未检查 `.bsim-hero-options` 子按钮的 `getBoundingClientRect().right <= window.innerWidth`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-608-settings-coding-view-leaks-in-022-locales
- 同组: BUG-608-settings-coding-view-leaks-in-022-locales

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports`
- Boundary：`1280×800` 桌面端保持单行左右对齐，非 BizSim 会话的 `.heroWorkspaceRow` 不受影响，真实 Chrome `390×820` 复测 `.bsim-hero-options` 全部按钮 `right <= 390` 且零横向滚动。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS allows Hero workspace row"` -> `AssertionError: expected 'nowrap' to be 'wrap'`（未改 `shell.mjs` 前真实 DSH `.heroWorkspaceRow` 计算样式为 `flex-wrap: nowrap`）。
- 后绿: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS"` 3/3 passed（真实 DSH `.heroWorkspaceRow` 计算样式 `flex-wrap: wrap; row-gap: 4px;`，`.heroOptions` 计算样式 `flex-shrink: 1; max-width: 100%;`，`.bsim-v7-card-title` `display: inline-flex; gap: 5px;`，非 BizSim 行不受影响）；实时 Chrome `390×820` 复测 `rowScrollOverflow: 0, docScrollOverflow: 0, allWithin390: true`（`历史案件 (10) ↗` `right: 257`、`推演节奏：自动` `right: 367 <= 390`），`1280×800` 保持单行。
- 变异: `pnpm backlog:prove-red BUG-610-hero-options-clip-and-overflow-at-390px`

```diff
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -259,11 +259,9 @@ export var SHELL = {
       '.bsim-v7-card:hover:not(:disabled) { border-color: var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }',
       '.bsim-v7-card:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
       '.bsim-v7-card--primary { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
-      '.bsim-v7-card-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }',
+      '.bsim-v7-card-title { font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--dsw-alias-label-primary); }',
       '.bsim-v7-card-desc { font-size: 11.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); }',
-      '.bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; max-width: 100%; }',
-      'div:has(> div > [data-slot="conversation.hero.options"] .bsim-hero-options) { flex-wrap: wrap; row-gap: 4px; }',
-      'div:has(> [data-slot="conversation.hero.options"] .bsim-hero-options) { flex: 0 1 auto; max-width: 100%; }',
+      '.bsim-hero-options { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
       '.bsim-cases-advanced { margin-top: 10px; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 12px; color: var(--dsw-alias-label-secondary); }',
       '.bsim-cases-advanced summary { cursor: pointer; user-select: none; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
       '.bsim-cases-advanced summary:focus-visible { outline: 1.5px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
```

## 修复关联

- change: `cockpit-ui-022-chrome-and-responsive-purification`
- files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
