# Proposal: cases-view-blank-session-no-hijack

## Why

Opening a foreign-linked case from `Cases` creates a blank viewer session on `workspaceId` (`mode: 'view'`) whose `workingDirectory` points at that run directory while `blank === true` and `header.cwd === workspace.path`. Clicking DSH's "New session" (`uiWorkspace.startSession` -> `openWorkspace` -> `createInWorkspace`) immediately afterward reuses the first unarchived blank workspace member matching `summary.cwd === workspace.path`, hijacking the new session with the previously viewed case.

## 可观察断言

- 入口: 在多案件工作区中从左栏 `Cases` 点击「打开」预览已有会话的案件（`mode: 'view'`，未发送消息），随后点击左侧顶部「新会话」
- 看到: 先前只读预览留下的 run-bound 空白 viewer 会话被自动归档退出可复用池，新建出来的会话停留在未绑定案件的空白状态，右栏 `Brief` 显示「这个会话还没有打开案件」
- 反例: 若打开只读预览后点「新会话」未在 `createInWorkspace` 之前归档该空白 viewer，新增回归测试 `tests/contracts/cockpit-cases-client.spec.mjs :: clicking New session after Cases view open does not reuse run-bound blank viewer` 立即变红

## What Changes

- Support `mode: 'retire'` on existing `/bizsim/session/enter` host route (`packages/bizsim-pack/src/cockpit/routes.mjs` + `packages/bizsim-pack/src/host/workspace.mjs` `enterSession`) to validate and archive passed blank run-bound viewer candidates under `workspace` via `retirePriorViewers` (preserving the 7-route contract).
- Track `mode: 'view'` viewer session ids and wrap `uiWorkspace.openWorkspace` via `installViewerReuseGuard(ctx)` in `packages/bizsim-pack/src/client/surfaces/actions.mjs` (mounted in `registration.mjs`) so any blank run-bound viewer in the target workspace is retired via `/bizsim/session/enter` (`mode: 'retire'`) + `workspaces.archiveSession` before `createInWorkspace` selects a blank session.
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- Add regression tests in `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/lib/cockpit/cockpit.e2e.mjs`.
- 明确不做：不修改 `vendor/dsh` 源码，不新增第 8 条 HTTP 路由，不误伤已有对话轮次或属于运行 owner 的会话。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Retire run-bound blank viewer sessions before DSH opens a new workspace blank session.

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`
- Compatibility: Normal "New session" flows with no tracked or run-bound blank viewer execute zero extra fetches.
- Acceptance: Regression tests pass and live Chrome `journey.mjs` `J12 no-case-session` passes after viewing `case-rich` (`BUG-301`).

## Decomposition

- source_issue: `BUG-301-cases-open-view-blank-session-hijacks-new-session`
- change_count: 1
- this_change: cases-view-blank-session-no-hijack
- carried_issues: none
- why_this_many: Single client guard + existing `/bizsim/session/enter` retire mode fix one session-reuse seam.
- not_split_because: Client guard depends on host verification of candidate blank viewer bindings.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: ui
- bounded question: How do we prevent DSH's `createInWorkspace` blank-session reuse from picking an unarchived run-bound `mode: 'view'` viewer?
- adjacent contracts: `retirePriorViewers` (`host/workspace.mjs`), `openCase` (`actions.mjs`), and `registerCockpitRoutes` 7-route count (`routes.mjs`)
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/lib/cockpit/cockpit.e2e.mjs`
- not in scope: `vendor/dsh` `ui-workspace` implementation
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- discovery entry: `Cases -> Open -> New session`
- earliest capture layer: client
