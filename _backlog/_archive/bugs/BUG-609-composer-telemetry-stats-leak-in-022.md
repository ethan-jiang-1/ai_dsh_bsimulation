---
status: 已修
opened: 2026-12-07
severity: P1
fix: cockpit-ui-022-chrome-and-responsive-purification
family: cockpit-022-chrome-and-responsive-purification
review: agent
reviewed: 2026-12-06
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-609-composer-telemetry-stats-leak-in-022 RED then GREEN; [data-composer-dock] [data-composer-stat] hidden in whole-client and live Chrome
---

# BUG-609: DSH 0.2.2 composer telemetry stats (tok/s and cache hit %) leak below composer

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Client uses DSH native primitives, brand identity, and accessible responsive layout`）要求客户端通过纯 token 语义 CSS 净化残留的开发者/遥测宿主界面元素（无 `:nth-child`、无硬编码 hex），避免将底层 LLM 工程遥测暴露给商业决策者。
- **实际表现**：在 DSH `0.2.2` 活跃（非空白）会话的对话页与全景决策台（`决策台`）中，尽管 `cordis.patch.yml` 已配置 `ui-chat.config.performanceUsage: compact` 且 `SURFACE_CSS` 已隐藏 `ContextMeter`（`2%`），输入框正下方 `[data-composer-dock]` 仍持续展示 DSH `0.2.2` 新增的 `[data-composer-stat="activity"]`（如 `240 tok/s`）与 `[data-composer-stat="usage"]`（如 `缓存命中 61%` / `Cache hit 61%`）工程性能遥测条。

## 根因

- **Trigger**：用户在 DSH `0.2.2` 中打开任意已有消息轮次的非空白会话（含聊天视图与 `决策台` 视图）。
- **Mechanism**：DSH `0.2.2` 的 `@deepseek-ai/dsh-client-ui-chat` 在 `performanceUsage: compact` 模式下仍向 `conversation.composer.dock` 注入两个带稳定语义属性 `data-composer-stat`（`activity` 与 `usage`）的遥测控件（详见 `vendor/dsh/packages/client/ui-chat/README.zh.md`）。`packages/bizsim-pack/src/client/shell.mjs` 的 `SURFACE_CSS` 仅针对 `ContextMeter` 编写了 `[data-composer-dock] > span:has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"]) { display: none; }`，未覆盖 `[data-composer-dock] [data-composer-stat]`。
- **Boundary**：输入框核心交互控件（`+` 菜单、模型选择器、发送/停止按钮、附件区与 `conversation.input.dock` 上的 `CaseProgressDock` / `QuickstartDock`）以及插件卸载（`dispose()`）后宿主原有样式均必须不受影响；不得改动 `vendor/dsh`（守 `R-001`、`R-042`）。
- **Falsifier**：在挂接真实 `SURFACE_CSS` 与真实 `[data-composer-dock]` 结构的 `dsh-whole-client.vitest.ts` 测试中渲染带 `[data-composer-stat="activity"]` 与 `[data-composer-stat="usage"]` 的遥测控件，断言两者计算样式 `display === 'none'` 且插件 `dispose()` 后样式恢复可见；撤回 `[data-composer-dock] [data-composer-stat]` 规则时断言必红。

## 复现

1. 在隔离的 DSH `0.2.2` 环境中打开任意包含历史模型回复的非空白 BizSim 会话（例如绑定到 `case-whatif` 的会话）；
2. 观察输入框卡片底部 `[data-composer-dock]`，可见 `240 tok/s` 与 `缓存命中 61%`（同时在 `对话` 与 `决策台` 视图下均持续可见），而紧邻的 `ContextMeter`（`2%`）已被隐藏。
3. 确定性无浏览器复现：`pnpm test:client:whole` 中的永久回归用例 `SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact`。

## 本该红的检查

- **空间 + 入口缺口**：`tests/contracts/cockpit-surface.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts` 仅验证了 `ContextMeter` 的隐藏规则与 `ui-chat.config.performanceUsage: compact` 配置值，未在包含真实 `sessionStats` / `tokenUsage` 投影的非空白会话 DOM 上检查 `[data-composer-dock]` 中是否泄露 `[data-composer-stat]` 遥测条。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-608-settings-coding-view-leaks-in-022-locales
- 同组: BUG-608-settings-coding-view-leaks-in-022-locales

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact`
- Boundary：输入框交互控件与 `CaseProgressDock` / `QuickstartDock` 保持可见，且 `dispose()` 移除 `#bizsim-surface` 后 `[data-composer-stat]` 恢复可见。

## 红绿证据

- 先红: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS"` -> `AssertionError: expected 'inline' to be 'none'`（未改 `shell.mjs` 前 `[data-composer-dock] [data-composer-stat="activity"]` 计算样式为 `inline`）。
- 后绿: `node checks/test/run-whole-client.mjs -t "SURFACE_CSS"` 3/3 passed（`[data-composer-stat="activity"]` 与 `[data-composer-stat="usage"]` 计算样式均为 `display: none`，相邻输入框控件可见，且 `dispose()` 移除 `#bizsim-surface` 后恢复可见）；实时 Chrome 非空白会话复测聊天与决策台底部零 `tok/s` 与 `缓存命中 %` 泄露。
- 变异: `pnpm backlog:prove-red BUG-609-composer-telemetry-stats-leak-in-022`

```diff
--- a/packages/bizsim-pack/src/client/shell.mjs
+++ b/packages/bizsim-pack/src/client/shell.mjs
@@ -285,7 +285,6 @@ export var SHELL = {
       '[data-slot="settings.action"] > * { display: none; }',
       '[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Show coding view"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\30b3 \\30fc \\30c7 \\30a3 \\30f3 \\30b0 \\30d3 \\30e5 \\30fc \\3092 \\8868 \\793a"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Mostrar vista de codificaci\\f3 n"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Afficher la vue de codage"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Codieransicht anzeigen"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\41f \\43e \\43a \\430 \\437 \\430 \\442 \\44c  \\43f \\440 \\435 \\434 \\441 \\442 \\430 \\432 \\43b \\435 \\43d \\438 \\435  \\43a \\43e \\434 \\438 \\440 \\43e \\432 \\430 \\43d \\438 \\44f"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Mostrar visualiza\\e7 \\e3 o de codifica\\e7 \\e3 o"]) { display: none; }',
       '[data-composer-dock] > span:has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"]) { display: none; }',
-      '[data-composer-dock] [data-composer-stat] { display: none; }',
       '[data-slot="conversation.input.model"] button[aria-haspopup="menu"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }',
       '@media (prefers-reduced-motion: reduce) { .bsim-skeleton-line { animation: none; } .bsim-case, .bsim-button, .bsim-link { transition: none; } }',
       STUDIO_CSS,
```

## 修复关联

- change: `cockpit-ui-022-chrome-and-responsive-purification`
- files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
