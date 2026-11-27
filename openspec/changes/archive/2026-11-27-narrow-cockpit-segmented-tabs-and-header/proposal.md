# Proposal: narrow-cockpit-segmented-tabs-and-header

## Why

Under narrow split-pane widths (`~260-320px`), two UI layout regressions affect the right-sidebar `BizSim` tab (`cockpit-shell.mjs` / `shell.mjs`):
1. `DshSegmentedTabs` delegates to DSH's host `PRIMITIVES.SegmentedTabs` which renders `[role="tablist"]` / `[role="tab"]` without `.bsim-seg-tabs` / `.bsim-seg-tab` class names, allowing `[role="tab"]` buttons to wrap awkwardly or clip inside `.bsim-segmented`.
2. `.bsim-header-title` inside `SurfaceHeader` had `min-width: 0; overflow: hidden; text-overflow: ellipsis;`, allowing `.bsim-header-meta` and long `.bsim-header-level` paths/badges to squeeze short localized headers such as `过程` down to `过..`.

## 可观察断言

- 入口: 右侧栏 `BizSim` 标签页在窄分栏宽度（`260px`–`320px`）下查看 `过程` / `简报` / `推演设置`。
- 看到: 顶部 `SegmentedTabs` 保持单行可横向滚动且标签文字不折行，`SurfaceHeader` 中的短标题（如 `过程`）完整显示而不被截成 `过..`。
- 反例: 若去掉 `packages/bizsim-pack/src/client/shell.mjs` 中的 `.bsim-segmented [role="tablist"]` 与 `.bsim-header-title { flex-shrink: 0; }` 规则，`tests/contracts/cockpit-shell.spec.mjs` 立即变红。

## What Changes

- Protect `.bsim-header-id > svg` and `.bsim-header-title` with `flex-shrink: 0` (removing title truncation so short headings stay legible while `.bsim-header-level` absorbs excess width via `flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis`).
- Add `.bsim-segmented [role="tablist"]` (`display: flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; scrollbar-width: none;`) and `.bsim-segmented [role="tab"]` (`white-space: nowrap; flex-shrink: 0;`) styles alongside the fallback `.bsim-seg-tabs` / `.bsim-seg-tab` rules.
- 明确不做：不修改 `vendor/dsh` 原生组件实现，不改变 `SHELL.header` 的 `38px` 固定高度。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: narrow split-pane `SegmentedTabs` single-line horizontal scroll and `SurfaceHeader` non-truncating title layout.

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-shell.spec.mjs`
- Compatibility: CSS-only layout safeguard inside existing `SURFACE_CSS` token rules; zero API or DOM structure change.
- Acceptance: `node --test tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs && pnpm typecheck` and `pnpm backlog:prove-red BUG-305-narrow-cockpit-segmented-tabs-wrap-and-header-truncates`.

## Decomposition

- source_issue: `BUG-305-narrow-cockpit-segmented-tabs-wrap-and-header-truncates`
- change_count: 1
- this_change: `narrow-cockpit-segmented-tabs-and-header`
- carried_issues: none
- why_this_many: single CSS-layer cockpit shell defect in `SURFACE_CSS`
- not_split_because: both segmented-tab wrapping and header-title squishing share the same narrow-pane flex layout fix in `shell.mjs`
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: How does `SURFACE_CSS` keep host-rendered `SegmentedTabs` single-line and prevent `SurfaceHeader` short titles from collapsing under narrow right-sidebar widths?
- adjacent contracts: `CockpitShell` fixed `38px` header height; `.bsim-header-level` ellipsis check in `tests/contracts/cockpit-surface.spec.mjs`
- evidence seam: `tests/contracts/cockpit-shell.spec.mjs`
- not in scope: modifying `vendor/dsh` or changing `SurfaceHeader` JSX props
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: right-sidebar `BizSim` cockpit tab (`Brief` / `Process` / `Settings`)
- earliest capture layer: `tests/contracts/cockpit-shell.spec.mjs`
