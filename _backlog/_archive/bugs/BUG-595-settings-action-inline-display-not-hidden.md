---
status: 已修
opened: 2026-12-06
severity: P1
fix: fix-settings-action-chrome-hiding
family: none
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: backlog:prove-red BUG-595-settings-action-inline-display-not-hidden RED then GREEN
---

# BUG-595: 设置弹窗右上角打开配置文件按钮未被隐藏（inline style 覆盖 CSS）

## 症状

违反 [openspec/specs/cockpit/ui/spec.md](../../openspec/specs/cockpit/ui/spec.md) `Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout`（`semantic CSS rules purify developer/telemetry chrome`）与 UX v8 `desk-orthogonal-ia-and-live-run` AC3（隐藏设置页「打开配置文件」入口）。

在真实 DSH Web 页面（`dsh --profile bizsim` + Chrome）打开「设置」弹窗时：
- 预期：右上角「打开配置文件」（`[data-slot="settings.action"]`）应被隐藏，不向无 IDE/配置文件心智的商业决策者暴露工程配置文件入口。
- 实际：「打开配置文件」按钮依然完整渲染且可点击（实测 `btnVisible: true`、`x: 896, y: 44, width: 94, height: 28`）。

## 根因

- **Trigger**：DSH `ui-slots` 对列表槽容器 `<div data-slot="settings.action">` 注入内联样式 `style="display: contents;"`。
- **Mechanism**：[packages/bizsim-pack/src/client/shell.mjs](../../packages/bizsim-pack/src/client/shell.mjs) 中 `SURFACE_CSS` 仅写了 `[data-slot="settings.action"] { display: none; }`。在 CSS 级联优先级中，宿主内联样式 `style="display: contents;"` 优先级高于普通属性选择器，导致 `computedDisplay` 仍为 `contents`，子节点 `<div class="..._action"><button>打开配置文件</button></div>` 原样渲染。
- **Boundary**：仅隐藏 `[data-slot="settings.action"]` 内的按钮/子节点（例如 `[data-slot="settings.action"] > * { display: none; }`，严守 `R-001` 不改 `vendor/dsh/` 且零 `:nth-child`/hex），不得影响 `settings.general.item` 其余 5 项通用系统设置或「模型」配置页。
- **Falsifier**：在真实 DSH 66 插件组装或真实 DSH 页面中渲染 `SettingsRoot` 时，`[data-slot="settings.action"]` 子节点 `getComputedStyle(el).display` 若仍非 `none` 或 `getClientRects().length > 0`，即证实缺陷仍存在。

## 复现

1. 在隔离 `DSH_HOME` 安装 `packages/bizsim-pack` 并启动 `dsh --profile bizsim --port <port> --no-open`。
2. Chrome 打开页面，关闭「预览版说明」与「开始使用」引导弹窗后，点击左下角「··· 更多」→「设置」。
3. 观察右上角仍可见「打开配置文件」按钮；DOM 检查得 `<div data-slot="settings.action" style="display: contents;">...<button>打开配置文件</button>...</div>`，`getComputedStyle(slot).display === 'contents'`。

## 本该红的检查

- **缺失面（入口 / 断言）**：`tests/contracts/cockpit-surface.spec.mjs` 仅用静态正则检查 `SURFACE_CSS` 是否包含 `[data-slot="settings.action"]` 字符串；`tests/contracts/dsh-whole-client.vitest.ts`（66 插件真实运行时）与 `probes/e2e/dom-replay.mjs` 均未打开 DSH 原生 `Settings` 弹窗并检查 `[data-slot="settings.action"]` 子节点在 `ui-slots` 内联 `display: contents` 下的最终可见性。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: BUG-596/BUG-597（只读查看器隔离）、BUG-598（Cases 工作区标签）、BUG-599（商业标题回退）与 BUG-600/BUG-601（E2E 探针）分属不同契约家族。
- rejected 检查: R-001（不改 `vendor/dsh/`）、R-042（仅 token-only 语义 CSS，零 `:nth-child`/hex/CJK）、R-043（走 rolldown 构建）、R-046（浏览器无关的 66 插件运行时验证）。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings
- Boundary：通用设置中其余 5 项（语言、外观、字号、工作步骤展示/收起时机、发送行为、性能与用量）及「模型」页保持可见可交互；`Show coding view` / `显示代码工作视图` 仍保持隐藏。

## 红绿证据

- 先红: `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings" tests/contracts/dsh-whole-client.vitest.ts` -> `AssertionError: expected 'block' to be 'none'`（`[data-slot="settings.action"]` 的宿主内联 `style="display: contents;"` 覆盖了旧规则）
- 后绿: 同一 Vitest 命令 -> `1 passed`；`tests/contracts/cockpit-surface.spec.mjs` -> `11/11 pass`
- 变异: `pnpm backlog:prove-red BUG-595-settings-action-inline-display-not-hidden`

```diff
diff --git b/packages/bizsim-pack/src/client/shell.mjs a/packages/bizsim-pack/src/client/shell.mjs
index a9ef9db7..933998e3 100644
--- b/packages/bizsim-pack/src/client/shell.mjs
+++ a/packages/bizsim-pack/src/client/shell.mjs
@@ -280,7 +280,7 @@ export var SHELL = {
       '.bsim-live-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 8px; margin-bottom: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-base); font-size: 11px; color: var(--dsw-alias-label-secondary); }',
       '[data-slot="conversation.input.dock"]:has(.bsim-dock) [data-testid="todo-panel"] { display: none; }',
       '[data-slot="conversation.chat.turnTail"]:has([data-presented-files-row]) .bsim-turn-card-final { display: none; }',
-      '[data-slot="settings.action"] > * { display: none; }',
+      '[data-slot="settings.action"] { display: none; }',
       '[data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="\\663e \\793a \\4ee3 \\7801 \\5de5 \\4f5c \\89c6 \\56fe"]), [data-slot="settings.general.item"] > :has(button[role="switch"][aria-label="Show coding view"]) { display: none; }',
       '[data-composer-dock] > span:has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"]) { display: none; }',
       '[data-slot="conversation.input.model"] button[aria-haspopup="menu"] > span:has([data-model-id]) + span:not([data-state]) { display: none; }',
```

## 修复关联

- Fix change: `openspec/changes/archive/2026-12-06-fix-settings-action-chrome-hiding`
- `packages/bizsim-pack/src/client/shell.mjs`（同文件其余 `[data-slot="..."]` 规则已逐一扫面，仅 `settings.action` 直接命中带内联 `display: contents` 的容器）
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/dsh-whole-client.vitest.ts`
- `tests/contracts/cockpit-surface.spec.mjs`
