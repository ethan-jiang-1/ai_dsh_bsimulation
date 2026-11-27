# Proposal: mobile-cases-detail-no-overlap

## Why

At `390×844` mobile viewports, opening a case detail preview on `Cases` overlapped `.bsim-cases-detail` vertically on top of `.bsim-cases-master` card action buttons because `@media (max-width: 820px)` in `shell.mjs` switched only `grid-template-columns` with `height: auto` while leaving `.bsim-cases-master` visible above `.bsim-cases-detail` inside a compressed grid container.

## 可观察断言

- 入口: 将视口设为 `390×844` 打开 `Cases`，点击任意案件选中预览（触发 `.bsim-cases-page--detail`）。
- 看到: `.bsim-cases-page` 使用 `flex-direction: column`、`.bsim-cases-master` 与 `.bsim-cases-detail` 保持 `flex: 0 0 auto` 不重叠，并在 `.bsim-cases-page--detail` 选中态收起主列表实现清晰单视图预览（可通过「收起预览」或 `Escape` 退回列表）。
- 反例: 回退 `shell.mjs` `@media (max-width: 820px)` 规则并重跑 `cockpit-surface.spec.mjs`，回归测试变红。

## What Changes

- Update `@media (max-width: 820px)` in `packages/bizsim-pack/src/client/shell.mjs` to use flex column layout (`display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto`), prevent child compression (`flex: 0 0 auto; min-height: max-content`), and hide `.bsim-cases-master` when `.bsim-cases-page--detail` is active.
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- 明确不做：不改动桌面宽屏（`> 820px`）双栏独立滚动布局与 `Cases` 数据逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: extend `Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow` so `<= 820px` prevents master/detail vertical overlap via flex layout and single-pane detail drill-down.

## Impact

- Owner files: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: affects `@media (max-width: 820px)` only; desktop `> 820px` remains two-column master-detail.
- Acceptance: `tests/contracts/cockpit-surface.spec.mjs`, `pnpm backlog:prove-red BUG-296-mobile-390px-cases-detail-overlaps-card-button`

## Decomposition

- source_issue: `BUG-296-mobile-390px-cases-detail-overlaps-card-button`
- change_count: 1
- this_change: `mobile-cases-detail-no-overlap`
- carried_issues: none
- why_this_many: single CSS responsive rule under `@media (max-width: 820px)`
- not_split_because: `.bsim-cases-page--detail` is already toggled in `cases.mjs`
- landing_order: 5

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/shell.mjs`
- seam: ui
- bounded question: Does `@media (max-width: 820px)` prevent `.bsim-cases-master` and `.bsim-cases-detail` from ever overlapping vertically at `390×844`?
- adjacent contracts: `Cases` `.bsim-cases-page--detail`, `CaseDetailPane`
- evidence seam: `tests/contracts/cockpit-surface.spec.mjs`
- not in scope: `> 820px` desktop layout
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/shell.mjs`
- discovery entry: `Cases` page at `390×844` mobile viewport
- earliest capture layer: `tests/contracts/cockpit-surface.spec.mjs`
