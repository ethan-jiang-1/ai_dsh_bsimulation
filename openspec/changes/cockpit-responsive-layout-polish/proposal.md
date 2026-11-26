# Proposal: cockpit-responsive-layout-polish

## Why

Multi-viewport screenshots (`1280×820`, `390×844`, and split-pane document previews) surfaced four responsive CSS/layout defects (`BUG-289`):
1. Action buttons in `.bsim-cases-detail-head` wrap vertically character-by-character and `.bsim-search-row` shrinks `DshInput` to ~158px because flex shrinking and full-width row styling are missing.
2. `.bsim-footer` uses `position: sticky; bottom: 0` with fixed `var(--dsw-alias-bg-base)`, clipping scrolling content and clashing with `.bsim-cases-detail`'s `var(--dsw-alias-bg-module-platform)` background.
3. In narrow split-pane right sidebars (~300px), `SurfaceHeader` level/tags collide with timestamp metadata and `.bsim-seg-tab` labels truncate mid-word.
4. At `390×844` without host primitive wrappers, `@media (max-width: 820px)` leaves `.bsim-cases-page` locked at `height: 100%; overflow: hidden` with horizontal squeeze.

## 可观察断言

- 入口: `Cases` 主面板（1280px 桌面、390px 窄端）及打开分屏预览后的右侧 `BizSim`（`SegmentedTabs` + `SurfaceHeader` + `.bsim-footer`）
- 看到: `.bsim-button` 不竖直折字、`.bsim-search-row` 内搜索框撑满父列宽、`.bsim-footer` 采用正常文档流与透明继承背景不再贴底截断或撞色、`.bsim-header-id`/`.bsim-header-level`/`.bsim-seg-tab` 在窄栏安全省略号收缩或横向滚动而不重叠碰撞、`390px` 移动端 `.bsim-cases-page` 允许纵向滚动且零横向溢出（无任何 hex 硬编码）
- 反例: 若回退上述 `SURFACE_CSS` 与 `CaseDetailPane` 头容器弹性约束，`tests/contracts/cockpit-surface.spec.mjs` 中 `SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow` 立即转红

## What Changes

- Update `SURFACE_CSS` in `packages/bizsim-pack/src/client/shell.mjs`:
  - `.bsim-button`: `white-space: nowrap; flex-shrink: 0;`
  - `.bsim-search-row`: `width: 100%;` and `.bsim-search-row > * { width: 100%; box-sizing: border-box; }`
  - `.bsim-footer`: remove `position: sticky; bottom: 0;` and fixed `background: var(--dsw-alias-bg-base)` so it sits cleanly in normal flow matching any host surface.
  - `.bsim-header-id`, `.bsim-header-level`, `.bsim-header-meta`, `.bsim-seg-tabs`, `.bsim-seg-tab`: safe flex shrinkage, ellipsis truncation, non-wrapping tab pills with horizontal overflow container instead of colliding/chopping.
  - `.bsim-cases-detail-head`: `flex-wrap: wrap;` and `@media (max-width: 820px)` clean scrollable stacking without horizontal overflow.
- Add `minWidth: 0` on the detail title block and `flexShrink: 0` on the detail action group inside `CaseDetailPane` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`).
- Rebuild `packages/bizsim-pack/src/client/client.js` and add responsive CSS assertions in `tests/contracts/cockpit-surface.spec.mjs`.
- 明确不做：不修改 `CockpitShell` 的 `SHELL.root` / `SHELL.header` / `SHELL.body` / `SHELL.content` 滚动契约；不引入任何 hex 颜色字面量。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `SURFACE_CSS` and `CaseDetailPane` enforce non-wrapping buttons, full-width search inputs, non-sticky footers, non-overlapping narrow split headers/tabs, and overflow-free mobile `Cases` layout.

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-surface.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward compatible; preserves all `SHELL` layout invariants and DSH token-only palette.
- Acceptance: `tests/contracts/cockpit-surface.spec.mjs` (`SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow`) and `pnpm backlog:prove-red BUG-289-layout-narrow-button-wrap-sticky-footer-overlap`.

## Decomposition

- source_issue: `BUG-289-layout-narrow-button-wrap-sticky-footer-overlap`
- change_count: 1
- this_change: `cockpit-responsive-layout-polish`
- carried_issues: none
- why_this_many: single responsive `SURFACE_CSS` + header flex containment fix cluster (`BUG-289`)
- not_split_because: all four layout defects stem from missing flex/width/sticky bounds in the same stylesheet (`shell.mjs`) and detail header (`cases.mjs`)
- landing_order: Wave D Change 9

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: How does `SURFACE_CSS` stay overflow-free, non-overlapping, and non-clipped across 1280px, 390px, and narrow split-pane widths?
- adjacent contracts: `CockpitShell` scroll contract in `tests/contracts/cockpit-shell.spec.mjs` and token-only palette in `tests/contracts/cockpit-surface.spec.mjs`
- evidence seam: `tests/contracts/cockpit-surface.spec.mjs`
- not in scope: altering DSH host container widths inside `vendor/dsh`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: `_backlog/bugs/BUG-289-layout-narrow-button-wrap-sticky-footer-overlap.md`
- earliest capture layer: `tests/contracts/cockpit-surface.spec.mjs`
