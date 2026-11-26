# Proposal: ambient-sidebar-reactive-cache

## Why

`SessionRowMark` and `SessionRowHover` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` read `getCachedProjection(props.sessionId)` synchronously during render without subscribing to updates on `passiveBySession` in `packages/bizsim-pack/src/client/store.mjs`. When a session mounts its sidebar row before its projection completes (such as a newly created case via H0 or `/bizsim/session/enter`), the row stays blank until an unrelated full sidebar remount happens (`BUG-283`).

## 可观察断言

- 入口: DSH Web 左侧工作区会话列表与右侧对话区（新建或首次通过 H0 绑定 BizSim 案件的会话）
- 看到: 无需刷新页面或切换重建左侧树，当前会话行的 `SessionRowMark` 罗盘标记与悬停 `SessionRowHover` 简报状态在投影缓存写入后即时出现；普通非 BizSim 会话仍保持静默，且不触发每行额外 `/bizsim/projection` 请求风暴
- 反例: 若回退 `store.mjs` 被动缓存订阅通知或改回无订阅读取 `getCachedProjection`，`tests/contracts/cockpit-surface.spec.mjs` 中 `SessionRowMark re-renders reactively when passive cache populates after mount` 立即转红

## What Changes

- Add lightweight passive-cache subscriber tracking (`notifyPassive`, `usePassiveProjection`) in `packages/bizsim-pack/src/client/store.mjs` whenever `passiveBySession` is written or reset.
- Subscribe `SessionRowMark` and `SessionRowHover` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` via `usePassiveProjection(props.sessionId)` while continuing zero per-row network fetches.
- Rebuild `packages/bizsim-pack/src/client/client.js` and add reactive mount regression coverage in `tests/contracts/cockpit-surface.spec.mjs`.
- 明确不做：不让左侧会话列表行主动批量发起 `/bizsim/projection` 请求；不改变非 BizSim 会话 `noCase` 静默约定。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `SessionRowMark` and `SessionRowHover` reactively re-render from `passiveBySession` updates after initial mount without extra fetches.

## Impact

- Owner files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-surface.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward compatible; preserves read-only cached consumption for sidebar rows.
- Acceptance: `tests/contracts/cockpit-surface.spec.mjs` (`SessionRowMark re-renders reactively when passive cache populates after mount`) and `pnpm backlog:prove-red BUG-283-sidebar-session-row-mark-missing-reactive-subscription`.

## Decomposition

- source_issue: `BUG-283-sidebar-session-row-mark-missing-reactive-subscription`
- change_count: 1
- this_change: `ambient-sidebar-reactive-cache`
- carried_issues: none
- why_this_many: single client passive-cache subscription contract shared by left-sidebar ambient slots (`BUG-283`)
- not_split_because: producer notification (`store.mjs`) and consumer hook (`ambient.mjs`) form one minimal pub/sub pair
- landing_order: Wave B Change 3

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/store.mjs`
- seam: ui
- bounded question: How do mounted left-sidebar ambient row components reflect passive projection arrival without polling or remounting the sidebar tree?
- adjacent contracts: ambient perception slots and non-BizSim session silence in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-surface.spec.mjs`
- not in scope: changing server projection routes or adding N+1 sidebar fetches
- triggered policies: balanced client bundle, zero-fetch sidebar row policy, modular 400-line ceiling

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/store.mjs`
- discovery entry: `_backlog/bugs/BUG-283-sidebar-session-row-mark-missing-reactive-subscription.md`
- earliest capture layer: `tests/contracts/cockpit-surface.spec.mjs`
