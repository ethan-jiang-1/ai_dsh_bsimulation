# Proposal: fix-settings-action-chrome-hiding

## Why

In DSH's real `ui-renderer` (`scoped-slots.tsx`), every `[data-slot="..."]` outlet wrapper carries inline `style="display: contents;"` (`ANCHOR_STYLE`). Because `SURFACE_CSS` in `packages/bizsim-pack/src/client/shell.mjs` targeted bare `[data-slot="settings.action"] { display: none; }`, the host inline style won the CSS cascade and left the `Open configuration file` / `打开配置文件` button visible and clickable in the Settings modal (BUG-595), violating `openspec/specs/cockpit/ui/spec.md` (`Client uses DSH native primitives, brand identity, and accessible responsive layout`).

## 可观察断言

- 入口: 在安装了 `dsh-bizsim-pack` 的 DSH Web 页面打开「设置」弹窗（真实 `SettingsRoot` + `SettingsDocumentAction`）。
- 看到: `[data-slot="settings.action"]` 内的「打开配置文件 / Open configuration file」动作节点计算样式为 `display: none` 不可见，而通用设置各项保持可见可交互。
- 反例: 将 `packages/bizsim-pack/src/client/shell.mjs` 的 `[data-slot="settings.action"] > *` 退回 `[data-slot="settings.action"]`；`tests/contracts/dsh-whole-client.vitest.ts` 对应回归用例必红（`expected 'block' to be 'none'`）。

## What Changes

- 将 `SURFACE_CSS` 中隐藏设置页配置文件入口的选择器修正为 `[data-slot="settings.action"] > * { display: none; }`，绕过宿主 `ui-slots` 外壳的内联 `style="display: contents;"` 级联覆盖。
- 重新构建 `packages/bizsim-pack/client/client.js`。
- 在 66 插件真实客户端测试 `tests/contracts/dsh-whole-client.vitest.ts` 中打开真实 DSH `Settings` 弹窗（`settings/describe` 返回 `hasDocument: true`），断言 `[data-slot="settings.action"]` 子节点 `getComputedStyle(...).display === 'none'` 且通用设置项保持可见。
- 强化 `tests/contracts/cockpit-surface.spec.mjs` 的 CSS 选择器断言，禁止回退到裸 `[data-slot="settings.action"]`。
- 明确不做：不修改只读 `vendor/dsh/`，不引入 `:nth-child`、hex 颜色或硬编码文案，不触碰其他通用设置或模型配置页。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
- Compatibility: 纯 CSS 选择器修复，完全兼容 DSH 宿主 `ui-slots` 渲染契约。
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-surface.spec.mjs` + `pnpm backlog:prove-red BUG-595-settings-action-inline-display-not-hidden` 全绿。

## Decomposition

- source_issue: `BUG-595-settings-action-inline-display-not-hidden`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract: semantic CSS chrome purification inside DSH inline `display: contents` slot wrappers; 1 bug card, 1 landing.
- not_split_because: single CSS selector fix and its real-host Vitest regression form one minimal atomic diff.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: Why did `[data-slot="settings.action"] { display: none; }` fail to hide `SettingsDocumentAction` in real DSH Web, and what token-only selector hides its children without touching `vendor/dsh`?
- adjacent contracts: `settings.general.item` visibility and `Show coding view` hiding rule remain untouched.
- evidence seam: 66-plugin real DSH Web runtime (`tests/contracts/dsh-whole-client.vitest.ts`) + stylesheet contract (`tests/contracts/cockpit-surface.spec.mjs`).
- not in scope: `vendor/dsh`, other UX v8 bugs (`BUG-596`..`BUG-601`).
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: real DSH Web Settings modal (`SettingsRoot` + `SettingsDocumentAction`)
- earliest capture layer: `tests/contracts/dsh-whole-client.vitest.ts` (66-plugin jsdom computed style)
