---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-chrome-and-responsive-purification
family: cockpit-022-chrome-and-responsive-purification
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-608-settings-coding-view-leaks-in-022-locales RED then GREEN; 8-locale DSH 0.2.2 Settings DeveloperToolsRow hidden in whole-client and live Chrome
---

# BUG-608: Show coding view switch leaks in DSH 0.2.2 non-zh/en built-in locales

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Client uses DSH native primitives, brand identity, and accessible responsive layout`）要求客户端以纯 token 语义 CSS 净化残留的宿主开发者/遥测界面（无 `:nth-child`、无硬编码 hex、无字典外 CJK 字面量），隐藏通用设置中的 `显示代码工作视图` / `Show coding view` 开发者开关。
- **实际表现**：DSH `0.2.2` 新增了 6 种内置界面语言（`ja`、`es`、`fr`、`de`、`ru`、`pt`，连同原有 `zh`/`en` 共 8 种语言）。当用户在设置中切换到任意新增内置语言（例如 `日本語`）时，`ui-settings-general` 的 `DeveloperToolsRow` 开关（如 `コーディングビューを表示`）重新在通用设置中可见，允许商业用户误开启开发者轨迹、代码差异与全部 9 项内部 Agent 预设，直接破坏 BizSim 净化后的商业决策台。

## 根因

- **Trigger**：用户在 DSH `0.2.2` 设置中将界面语言切换为 `ja`、`es`、`fr`、`de`、`ru` 或 `pt` 任一新增内置语言，并打开通用设置页。
- **Mechanism**：`packages/bizsim-pack/src/client/shell.mjs` 中的 `SURFACE_CSS` 仅通过 `[aria-label="\663e \793a \4ee3 \7801 \5de5 \4f5c \89c6 \56fe"]` 与 `[aria-label="Show coding view"]` 两个 `0.2.1` 时代的语言标签隐藏 `[data-slot="settings.general.item"]` 内的 `DeveloperToolsRow` 开关，未覆盖 DSH `0.2.2` 新增的 6 种内置语言（`vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts` 中 `developerTools.title` 的 6 组本地化文案）。
- **Boundary**：通用设置内其余所有面向终端用户的合法控件（语言、外观、字号、工作步骤展示、工作步骤收起时机、收起后显示的回复、繁忙时的发送行为、性能与用量、当前版本）在全部 8 种语言下均必须保持可见与可交互；不得使用 `:nth-child`、不得写入字典外字面量 CJK、不得改动 `vendor/dsh`（守 `R-001`、`R-042`、`CHARTER.md` §10）。
- **Falsifier**：在真实 `dsh-whole-client.vitest.ts`（挂接真实 `ui-settings-general` 与 `dsh-client-locale`）中将界面语言逐一切换到 `ja`/`es`/`fr`/`de`/`ru`/`pt`（及 `zh`/`en`），断言 `DeveloperToolsRow` 所在行计算样式 `display === 'none'` 且其余通用设置行保持可见；撤回 6 种新语言选择器时断言必红。

## 复现

1. 启动隔离 `0.2.2` 开发 Web UI（`bash tools/dev/gui.sh --json --verify`）；
2. 打开左下角「更多」→「设置」→「通用设置」，将「语言」切换为 `日本語`（或 `Español`/`Français`/`Deutsch`/`Русский`/`Português`）；
3. 观察通用设置列表，可见 `コーディングビューを表示`（`button[role="switch"][aria-label="コーディングビューを表示"]`）处于可见状态，而切换回 `中文` 或 `English` 时该行被隐藏。
4. 确定性无浏览器复现：`pnpm test:client:whole` 中的永久回归用例 `SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows`。

## 本该红的检查

- **空间 + 断言缺口**：`tests/contracts/cockpit-surface.spec.mjs` 仅正则断言 `SURFACE_CSS` 包含 `Show coding view`，`tests/contracts/dsh-whole-client.vitest.ts` 的 Settings 测试仅在默认中文下检验 `[data-slot="settings.action"]`，从未在 DSH `0.2.2` 新增的 6 种内置语言下验证 `DeveloperToolsRow` 的真实计算样式。

## 修复编组

- 编组: cluster
- 共同契约: `packages/bizsim-pack/src/client/shell.mjs` (`SURFACE_CSS`) purifies DSH 0.2.2 developer/telemetry host chrome across all built-in locales and keeps narrow 390px Hero rows overflow-free via scoped token-only semantic CSS without `:nth-child` or vendor edits
- 同组: BUG-608-settings-coding-view-leaks-in-022-locales, BUG-609-composer-telemetry-stats-leak-in-022, BUG-610-hero-options-clip-and-overflow-at-390px
- 不并组: none: all three live findings share the single `cockpit/ui` `shell.mjs` semantic CSS purification & responsive containment contract
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows`
- Boundary：全部 8 种语言下通用设置中的非开发者行（语言、外观、字号等）保持可见且可交互；`tests/contracts/cockpit-client.spec.mjs`（零字典外 CJK、零 hex）与 `tests/contracts/cockpit-surface.spec.mjs` 保持全绿。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS"` -> `AssertionError: DeveloperToolsRow must be hidden in locale ja (コーディングビューを表示): expected 'block' to be 'none'`（未改 `shell.mjs` 前 `zh`/`en` 通过、第 3 个语言 `ja` 立即失败）。
- 后绿: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS"` 3/3 passed（全部 8 种 DSH 0.2.2 内置语言 `zh`/`en`/`ja`/`es`/`fr`/`de`/`ru`/`pt` 下 `DeveloperToolsRow` 计算样式均为 `display: none`，且同级通用设置行可见）；实时 Chrome 切 `日本語` 验证 `swFound: true, rowDisplay: "none", rowHeight: 0, visibleCount: 9`。
- 变异: `pnpm backlog:prove-red BUG-608-settings-coding-view-leaks-in-022-locales`

```diff
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -283,7 +283,7 @@ export var SHELL = {
       '[data-slot="conversation.input.dock"]:has(.bsim-dock) [data-testid="todo-panel"] { display: none; }',
       '[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }',
       '[data-slot="settings.action"] > * { display: none; }',
-      '[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Show coding view"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\30b3 \\30fc \\30c7 \\30a3 \\30f3 \\30b0 \\30d3 \\30e5 \\30fc \\3092 \\8868 \\793a"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Mostrar vista de codificaci\\f3 n"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Afficher la vue de codage"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Codieransicht anzeigen"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\41f \\43e \\43a \\430 \\437 \\430 \\442 \\44c  \\43f \\440 \\435 \\434 \\441 \\442 \\430 \\432 \\43b \\435 \\43d \\438 \\435  \\43a \\43e \\434 \\438 \\440 \\43e \\432 \\430 \\43d \\438 \\44f"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Mostrar visualiza\\e7 \\e3 o de codifica\\e7 \\e3 o"]) { display: none; }',
+      '[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Show coding view"]) { display: none; }',
       '[data-composer-dock] > span:has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"]) { display: none; }',
       '[data-composer-dock] [data-composer-stat] { display: none; }',
       '[data-slot="conversation.input.model"] button[aria-haspopup="menu"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }',
```

## 修复关联

- change: `cockpit-ui-022-chrome-and-responsive-purification`
- files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
