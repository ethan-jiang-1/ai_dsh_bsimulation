# Proposal: cases-open-auto-open-after-adopt

## Why

When opening a case from `Cases` (`openCase`), `sidebarRight.mounted` changes to `sessionId` synchronously when `uiWorkspace.openSession(sessionId)` updates selection, before React mounts the conversation pane and calls `sidebarRight.adopt(sessionId)`. Both `triggerAutoOpenWhenMounted` (`actions.mjs`) and `useOneShotAutoOpen` (`ambient.mjs`) called `markAutoOpenedSession(sessionId)` BEFORE `sidebarRight.openTab(...)`, which throws `'sidebarRight: no session surface is mounted'` prior to adoption—silently failing to open the BizSim panel while permanently consuming the one-shot auto-open token.

## 可观察断言

- 入口: 在 `Cases` 列表点击任意案件卡片的「打开」按钮跳转到会话主视图
- 看到: 等待会话右侧面板 React surface 完成 `adopt(sessionId)` 后，右侧边栏自动展开并切换至 `BizSim` 简报标签页，不再停留在「开始」折叠态
- 反例: 若在 `sidebarRight.openTab` 抛错（`adopted` 未就绪）前提前 `markAutoOpenedSession(sessionId)`，新增回归测试 `tests/contracts/cockpit-cases-client.spec.mjs :: Cases open waits until sidebarRight session surface is adopted before consuming auto-open` 立即变红

## What Changes

- Add shared `tryAutoOpenCockpitTab(sidebarRight, sessionId)` in `packages/bizsim-pack/src/client/store.mjs` that invokes `sidebarRight.openTab` inside a guarded `try/catch` and calls `markAutoOpenedSession(sessionId)` ONLY after `openTab` succeeds without throwing.
- Update `triggerAutoOpenWhenMounted` (`packages/bizsim-pack/src/client/surfaces/actions.mjs`) and `useOneShotAutoOpen` (`packages/bizsim-pack/src/client/surfaces/ambient.mjs`) to use `tryAutoOpenCockpitTab` with bounded retry timers when `openTab` fails prior to `adopt(sessionId)`.
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- Add regression coverage in `tests/contracts/cockpit-cases-client.spec.mjs` simulating DSH's post-navigation `mounted`-before-`adopt` timing.
- 明确不做：不修改 `vendor/dsh` `SidebarRightController`，不改变已成功打开后的单次限制语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Ensure one-shot auto-open only consumes its per-session token after `sidebarRight.openTab` succeeds and retries briefly until `adopt(sessionId)` completes.

## Impact

- Owner files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
- Compatibility: Synchronous mocks where `openTab` never throws continue opening on the first synchronous call with zero timers.
- Acceptance: Regression test passes and live Chrome `Cases -> Open` expands the right sidebar to `BizSim` (`BUG-303`).

## Decomposition

- source_issue: `BUG-303-cases-open-still-leaves-right-sidebar-collapsed`
- change_count: 1
- this_change: cases-open-auto-open-after-adopt
- carried_issues: none
- why_this_many: All three touched client modules share the single auto-open token and retry contract.
- not_split_because: Store helper, action trigger, and ambient hook form one coherent lifecycle.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: ui
- bounded question: How does BizSim avoid losing its one-shot right-sidebar open when `mounted` fires before `adopt(sessionId)`?
- adjacent contracts: `useOneShotAutoOpen` in `ambient.mjs` and `hasAutoOpenedSession`/`markAutoOpenedSession` in `store.mjs`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs` and `packages/bizsim-pack/src/client/client.js`
- not in scope: Host `ui-sidebar-right` source in `vendor/dsh`
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/store.mjs`
- discovery entry: `Cases -> Open`
- earliest capture layer: client
