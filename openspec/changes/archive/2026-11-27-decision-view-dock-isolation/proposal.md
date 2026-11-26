# Proposal: decision-view-dock-isolation

## Why

When switching the conversation center pane to the full-screen `Decision` view (`conversation.view` -> `DecisionView`), the `CaseProgressDock` slot (`conversation.input.dock`) remains mounted below the viewport with a semi-transparent `--dsw-elevation-panel` backdrop, while `.bsim-view` lacks extra bottom clearance. As a result, `DecisionView` content scrolls behind `CaseProgressDock` and bleeds visually through the translucent dock surface (`BUG-287`).

## 可观察断言

- 入口: 中栏会话切换进入全屏 `Decision`（「决策」）视图时同时观察 `conversation.input.dock` 进度条容器与主滚动内容区
- 看到: `DecisionView` 激活挂载期间 `CaseProgressDock` 自动隐藏（返回 `null`）且宿主容器层 CSS 提供 `:has(.bsim-view) .bsim-dock { display: none; }` 兜底隔离；同时 `.bsim-dock` 在常规对话模式下采用不透明实底令牌 `var(--dsw-alias-bg-module-platform)`，`.bsim-view` 底部留足内边距避免裁切，卸载/切回对话标签后进度条恢复显示
- 反例: 若去掉 `DecisionView` 与 `CaseProgressDock` 的共享激活抑制或退回半透明 `.bsim-dock`，`tests/contracts/cockpit-client.spec.mjs` 中 `DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop` 立即转红

## What Changes

- Add ref-counted `retainDecisionView` / `useDecisionViewActive` tracking (cleared in `resetStore`) in `packages/bizsim-pack/src/client/store.mjs`.
- Retain/release the active Decision view state inside `DecisionView` (`packages/bizsim-pack/src/client/surfaces/brief.mjs`).
- Return `null` from `CaseProgressDock` (`packages/bizsim-pack/src/client/surfaces/ambient.mjs`) whenever `useDecisionViewActive()` is `true`.
- Update `SURFACE_CSS` (`packages/bizsim-pack/src/client/shell.mjs`) so `.bsim-dock` uses opaque `var(--dsw-alias-bg-module-platform)`, `.bsim-view` adds bottom padding (`16px 16px 36px`), and `:has(.bsim-view)` hides `.bsim-dock`.
- Rebuild `packages/bizsim-pack/src/client/client.js` and add regression test coverage in `tests/contracts/cockpit-client.spec.mjs`.
- 明确不做：不改变普通对话标签下的 `CaseProgressDock` 显示、折叠、深链行为；不移除 `SURFACE_CSS` 中的 `--dsw-elevation-panel`（popover/menu 保留使用）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `CaseProgressDock` suppresses itself while `DecisionView` is mounted, `.bsim-dock` uses an opaque surface background, and `.bsim-view` keeps bottom breathing room.

## Impact

- Owner files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: preserves `CaseProgressDock` in conversation chat mode and `--dsw-elevation-panel` on popovers/menus.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs` (`DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop`) and `pnpm backlog:prove-red BUG-287-decision-view-overlapped-by-progress-dock`.

## Decomposition

- source_issue: `BUG-287-decision-view-overlapped-by-progress-dock`
- change_count: 1
- this_change: `decision-view-dock-isolation`
- carried_issues: none
- why_this_many: single DecisionView / CaseProgressDock mutual exclusion and backdrop isolation contract (`BUG-287`)
- not_split_because: ref-counted hook, dock suppression, and opaque/clearance CSS together eliminate overlap cleanly
- landing_order: Wave C Change 7

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- seam: ui
- bounded question: How does the client prevent `CaseProgressDock` from overlapping and bleeding through `DecisionView`?
- adjacent contracts: ambient perception slots and `Decision` view rendering in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`
- not in scope: editing host `vendor/dsh` slot mount rules
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
- discovery entry: `_backlog/bugs/BUG-287-decision-view-overlapped-by-progress-dock.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
