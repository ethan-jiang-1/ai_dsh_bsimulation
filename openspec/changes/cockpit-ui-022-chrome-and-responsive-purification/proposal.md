# Proposal: cockpit-ui-022-chrome-and-responsive-purification

## Why

Live exploratory testing on DSH `0.2.2-rc.5` surfaced three P1 UI/UX defects sharing one client stylesheet contract family (`cockpit/ui` :: `Client uses DSH native primitives, brand identity, and accessible responsive layout`, single owner `packages/bizsim-pack/src/client/shell.mjs`):

1. **BUG-608 (P1, `0.2.2` 8-language regression)**: DSH `0.2.2` added 6 new built-in languages (`ja`, `es`, `fr`, `de`, `ru`, `pt`) to `ui-settings-general`. `SURFACE_CSS` only hid `DeveloperToolsRow` (`Show coding view`) for `zh` and `en`, causing the developer coding-view toggle (`コーディングビューを表示` etc.) to reappear in General Settings in all 6 new locales and letting business users expose Trajectory, Code Diffs, and all 9 internal Agent presets.
2. **BUG-609 (P1, `0.2.2` composer telemetry leak)**: On non-blank sessions (both Chat and Decision Desk), DSH `0.2.2`'s `ui-chat` renders `[data-composer-stat="activity"]` (`240 tok/s`) and `[data-composer-stat="usage"]` (`缓存命中 61%`) inside `[data-composer-dock]` even when `ui-chat.config.performanceUsage: compact` is set and `ContextMeter` is hidden.
3. **BUG-610 (P1, `390×820` narrow Hero clipping & overflow)**: When `casesCount > 0` on a `390×820` narrow/mobile viewport, `HeroOptionsEntry` (`[历史案件 (N) ↗] [推演节奏：自动]`) shares DSH `0.2.2`'s non-wrapping `.heroWorkspaceRow` flex row with the workspace chip and `.heroOptions` (`flex: none`), pushing `推演节奏：自动` 54px off the right viewport edge (`right: 444 > 390`) and creating an inner horizontal scrollbar.

## 可观察断言

- 入口: DSH `0.2.2` Web 客户端通用设置弹窗（`settings.general.item`）、非空白会话与决策台底部输入框（`[data-composer-dock]`）及 `390×820` 空白 Lead 首屏工作区行（`conversation.hero.options`）
- 看到: 全部 8 种 DSH `0.2.2` 内置语言下通用设置均隐藏 `Show coding view` 开发者开关（其余通用设置行保持可见）；非空白会话与决策台底部不再泄露 `tok/s` 与 `缓存命中 %` 工程遥测条；`390×820` 视口下 `HeroOptionsEntry` 自动换行且全部按钮 `rect.right <= 390`、零横向滚动。
- 反例: 撤回 `shell.mjs` 对应的 6 语言 `developerTools.title` 规则、`[data-composer-dock] [data-composer-stat]` 规则或 `.bsim-hero-options` 作用域换行规则，`tests/contracts/dsh-whole-client.vitest.ts` 对应三条回归用例与 `pnpm backlog:prove-red` 立即转红。

## What Changes

- `packages/bizsim-pack/src/client/shell.mjs`:
  - Extend `SURFACE_CSS` `settings.general.item` semantic rule to cover all 8 DSH `0.2.2` built-in `developerTools.title` `aria-label` values (`zh`, `en`, `ja`, `es`, `fr`, `de`, `ru`, `pt`, using CSS Unicode escapes for non-ASCII so zero CJK literals exist outside `dictionaries-zh`).
  - Add `[data-composer-dock] [data-composer-stat] { display: none; }` to silence DSH `0.2.2` `ui-chat` throughput/cache-hit telemetry pills below the composer while keeping all composer controls intact and cleanly restoring them on `dispose()`.
  - Add scoped `:has(...)` flex-wrap/shrink rules anchored strictly on `[data-slot="conversation.hero.options"] .bsim-hero-options` so the host `.heroWorkspaceRow` wraps cleanly and `.heroOptions` never overflows on `390×820` narrow viewports (plus flex gap spacing on `.bsim-v7-card-title`).
- Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- Add 3 permanent deterministic regressions in `tests/contracts/dsh-whole-client.vitest.ts` plus CSS contract guards in `tests/contracts/cockpit-surface.spec.mjs`.
- 明确不做：不修改 `vendor/dsh`（守 `R-001`）；不使用 `:nth-child`、硬编码 hex 或字典外字面量 CJK（守 `R-042`、`CHARTER.md` §10）；不新增或更改 `openspec/specs/` 条款（全部严格遵循既有 `cockpit/ui` 契约）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: Pure token-only semantic CSS inside `#bizsim-surface` (removed cleanly on Cordis `dispose()`), zero new DSH APIs or bundle slots, zero impact on non-BizSim sessions.
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` (3 new regressions), `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `pnpm test:page` (`dom-replay.mjs`), live Chrome `390×820` + `1280×800` re-verification, and per-card `pnpm backlog:prove-red` RED → GREEN.

## Decomposition

- source_issue: `BUG-608-settings-coding-view-leaks-in-022-locales`
- change_count: 1
- this_change: none
- carried_issues: `BUG-609-composer-telemetry-stats-leak-in-022`, `BUG-610-hero-options-clip-and-overflow-at-390px`
- why_this_many: one contract family (`cockpit/ui` `shell.mjs` semantic CSS host-chrome purification & responsive containment against DSH `0.2.2`); 3 cards, 1 stylesheet owner and client bundle landing
- not_split_because: all three bugs live in `packages/bizsim-pack/src/client/shell.mjs`, rebuild the single `client/client.js` bundle, and verify on the same 66-plugin whole-client + Chrome seam
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: How does `SURFACE_CSS` purify DSH `0.2.2`'s 8-locale coding-view toggle and `data-composer-stat` telemetry pills while letting `.heroWorkspaceRow` wrap `HeroOptionsEntry` cleanly at `390px` without touching `vendor/dsh` or breaking non-BizSim sessions?
- adjacent contracts: `openspec/specs/cockpit/ui/spec.md`, `openspec/rejected/cockpit.md` (`R-040`, `R-042`, `R-043`, `R-046`), `openspec/rejected/platform.md` (`R-001`)
- evidence seam: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-surface.spec.mjs` + live Chrome re-verification
- not in scope: `vendor/dsh` edits, runtime JS/slot overrides, locale sync contract changes (`settingsLocalePatch`), or spec deltas
- triggered policies: UI/UX pre-merge verification contract (`docs/engineering/testing.md`)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: live DSH `0.2.2-rc.5` Chrome exploratory testing (`390×820` + `1280×800`, 8 locales, non-blank session)
- earliest capture layer: whole-client vitest (`tests/contracts/dsh-whole-client.vitest.ts`) + stylesheet contract spec (`tests/contracts/cockpit-surface.spec.mjs`)
