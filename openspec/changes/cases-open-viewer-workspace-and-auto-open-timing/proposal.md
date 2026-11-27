# Proposal: cases-open-viewer-workspace-and-auto-open-timing

## Why

In current `vendor/dsh`, `ConversationContent.tsx` marks any blank session whose id is not attached to a workspace (`workspaces.items[].sessionIds`) as `inert = true` once the workspace list is ready, rendering `"选择工作区"` with a disabled composer. `openCase` created viewer sessions via `{ cwd: workspacePath, agentPreset: 'lead' }` whenever an unlinked or cross-home/stale case fell back to `sessions.create`, dropping the user into the disabled ungrouped blank hero. Additionally, `activateCaseSession` synchronously called `markAutoOpenedSession(sessionId)` + `sidebarRight.openTab(...)` before `sidebarRight.mounted` switched to `sessionId`, burning the one-shot auto-open token before `useOneShotAutoOpen` could open `BizSim` once mounted.

## 可观察断言

- 入口: 在含未挂接或跨 home 失效 `session_id` 案件的工作区，从 `Cases` 点击「打开」。
- 看到: `openCase` 使用 `workspaceId` 创建并挂入工作区（通过 `/bizsim/session/enter` + `workspaces.archiveSession` 退隐多余空白 viewer 防复用意图），且不在 `sidebarRight.mounted` 切换到新 `sessionId` 前提前消耗 `markAutoOpenedSession`。
- 反例: 恢复 `actions.mjs` 的 `{ cwd }` 与同步 `markAutoOpenedSession` 调用并重跑 `cockpit-client.spec.mjs`，回归测试变红。

## What Changes

- Prefer `{ workspaceId, agentPreset: 'lead' }` in `openCase` whenever `workspaceId` is known (resolved from explicit id or `workspaces.list` path match), falling back to `{ cwd }` only when no `workspaceId` is available; preserve `view` mode retirement via `/bizsim/session/enter` and `workspaces.archiveSession`.
- Guard `activateCaseSession` so when `sidebarRight.mounted` reports a different session, it defers `markAutoOpenedSession(sessionId)` + `sidebarRight.openTab` until `sidebarRight.mounted` transitions to `sessionId` instead of burning the one-shot token prematurely.
- 明确不做：不修改 `vendor/dsh`，不改变已有活跃非空 owner 会话的直开快路径，不篡改 `view` 模式下案件的 owner `session_id`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: update `The Cases page opens a transient viewer session` to pass `workspaceId` when known (preventing DSH blank-hero `选择工作区` state while preserving blank-viewer retirement) and wait for `sidebarRight.mounted === sessionId` before consuming one-shot auto-open.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: fixes DSH blank-hero UX while updating three prior unit assertions in `tests/contracts/cockpit-client.spec.mjs` that pinned the superseded `{ cwd }` / eager-`openTab` behavior.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs`, `pnpm backlog:prove-red BUG-294-cases-open-unlinked-or-stale-session-still-blank-hero`

## Decomposition

- source_issue: `BUG-294-cases-open-unlinked-or-stale-session-still-blank-hero`
- change_count: 1
- this_change: `cases-open-viewer-workspace-and-auto-open-timing`
- carried_issues: none
- why_this_many: single `openCase` / `activateCaseSession` activation path owns both viewer workspace creation and right-sidebar auto-open timing
- not_split_because: both causes live side-by-side in `actions.mjs` for unlinked/stale cases
- landing_order: 3

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: ui
- bounded question: Does opening an unlinked or stale case attach via `workspaceId` cleanly and wait for `sidebarRight.mounted === sessionId` before consuming one-shot `BizSim` auto-open?
- adjacent contracts: `/bizsim/session/enter`, `workspaces.archiveSession`, `useOneShotAutoOpen`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`
- not in scope: `vendor/dsh` `ConversationContent.tsx` or `ui-workspace`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- discovery entry: `Cases` card/detail `Open` button
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
