# Proposal: fix-case-session-liveness-and-viewer-isolation

## Why

Several related defects broke case/session boundary isolation and session liveness truth across `Cases`, `CaseProgressDock`, `registration`, and `host/workspace`:
1. `BUG-574` [P0]: Clicking new simulation from an active blank case viewer reused that run-bound blank viewer session because `retireWorkspaceViewers` skipped sessions with `retainedBy.mainView > 0` outside `viewSessions`, `startNewLeadSimulation` did not resolve/open the workspace cleanly through the guard, and `enterSession` lacked `mode: 'reset'` when `beforeOpen` landed on a run-bound session.
2. `BUG-583` [P1]: Overlapping `openCase` calls had no open-generation guard, letting an earlier slower `/bizsim/session/enter` call `activateCaseSession` last, while peer cards stayed clickable during flight.
3. `BUG-591` [P1]: Blank read-only case viewers left DSH's native composer enabled so user input turned the blank viewer into a live message on the run's working directory.
4. `BUG-592` [P1]: Opening a pending HITL case whose `sessionId` was stale/dead left the user in a read-only viewer with only "New simulation" and no continuation path for that case's pending HITL.
5. `BUG-593` [P1]: `CaseCard` displayed `'会话已挂接'` (`cases.linked`) purely from persisted `state.session_id` without checking shared DSH `sessions.list` / `archivedSessionIds` liveness.

## 可观察断言

- 入口: 在 `Cases` 列表、空白只读查看器的对话区与输入栏、以及右侧 `Brief`/`DecisionView` 之间切换、并发点击打开案件或发起新推演。
- 看到: 只读查看器的原生输入栏通过 DSH `conversation.blocks` 被锁定；`Cases` 中失效会话显示 `会话已失效`；待决 HITL 的孤儿查看器提供「在新建对话中继续回答」预填新会话入口；并发双击打开仅最新目标激活；从只读查看器点击新建推演后新会话工作目录始终回到项目根目录。
- 反例: 若回退 `BUG-574`/`BUG-583`/`BUG-591`/`BUG-592`/`BUG-593` 中任一修复 hunk，其对应在 `tests/contracts/cockpit-cases-client.spec.mjs` 中的同名永久回归立即红灯。

## What Changes

- `packages/bizsim-pack/src/host/workspace.mjs`: add `mode: 'reset'` to `enterSession` to reset a blank session's `workingDirectory` back to its project workspace while refusing run directories.
- `packages/bizsim-pack/src/client/viewer-tabs.mjs`: export `currentTabViewer()` and allow `blankWorkspaceMembers` to retire this tab's own `mainView`-retained blank viewer while continuing to protect external tabs and non-owned retained viewers (`BUG-563`).
- `packages/bizsim-pack/src/client/cases.mjs`: add shared `isLinkedSessionLive` and `sessionLivenessOf` (`'live' | 'stale' | 'unlinked'`).
- `packages/bizsim-pack/src/client/surfaces/actions.mjs`: unify `liveLinkedSessionId` onto `isLinkedSessionLive`, add monotonic `openGeneration` protection in `openCase`, add `resolveTargetWorkspace`, `resetLandedSessionIfNeeded` in `wrapUiWorkspace`, `installReadOnlyViewerComposerLock` via DSH `conversation.blocks`, and `resumePendingCaseInChat`.
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`: render `cases.sessionStale` on dead linked sessions using `sessionLivenessOf` and disable sibling Open buttons while `opening.id` is in flight.
- `packages/bizsim-pack/src/client/surfaces/{ambient,brief,decision-studio}.mjs` + `packages/bizsim-pack/src/client/helpers.mjs`: add `hasResumablePendingHitl` and render `viewer.resumePendingInChat` CTA when a blank viewer displays an unanswered non-blocked HITL.
- `packages/bizsim-pack/src/client/registration.mjs` + `dictionaries-{zh,en}.mjs` + `packages/bizsim-pack/client/client.js`: wire composer lock, clean new simulation workspace open, `sessions` to `Cases`, `onResumePendingCase`, and rebuild bundle.
- 明确不做：不修改 `vendor/dsh/`，不从 UI 侧写入 `state.json` 或劫持 `state.session_id`（`R-020`、`R-037`），不引入 `/runs/` 浏览器路径字面量（`R-037`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/client/{cases,helpers,registration,viewer-tabs,dictionaries-zh,dictionaries-en}.mjs`, `packages/bizsim-pack/src/client/surfaces/{actions,ambient,brief,cases,decision-studio}.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Live linked sessions continue reusing directly; external tabs and `retainedBy.mainView > 0` owned elsewhere stay protected; closed readonly viewers keep `BUG-562` no-CTA guarantee; zero `runs/` literals added to client bundle.
- Acceptance: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/lib/host/host-workspace.spec.mjs tests/contracts/dsh-client-contracts.spec.mjs`, `pnpm test:bilingual`, `pnpm test:client:whole`, `pnpm backlog:prove-red` x5

## Decomposition

- source_issue: `BUG-574-new-session-inherits-case-working-directory`
- change_count: 1
- this_change: fix-case-session-liveness-and-viewer-isolation
- carried_issues: `BUG-583-two-quick-opens-wrong-case`, `BUG-591-readonly-viewer-composer-sends`, `BUG-592-pending-hitl-orphaned-viewer-deadend`, `BUG-593-cases-session-linked-tag-stale`
- why_this_many: 单一契约家族（`cockpit/ui` case-session binding、viewer 隔离/只读锁定与会话 liveness 真值一致）
- not_split_because: 5 张卡片共同围绕同一 `sessions.list` + `workspaces.list` + `viewSessions` + `enterSession` 会话生命周期状态机
- landing_order: 1 of 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: protocol
- bounded question: 如何让 Case 打开、Viewer 只读隔离、新建推演清零以及 Cases 列表对同一套 DSH 会话活跃度真值与生命周期契约达成一致？
- adjacent contracts: `BUG-557` proxy cleanup, `BUG-563` cross-tab viewer protection, `BUG-562` readonly brief no-write CTA, `R-020` / `R-037` / `R-041` / `R-042`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- not in scope: modifying `vendor/dsh` `createInWorkspace` or writing `state.session_id` from browser UI
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- discovery entry: `tests/contracts/cockpit-cases-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs` + `tests/lib/host/host-workspace.spec.mjs`
