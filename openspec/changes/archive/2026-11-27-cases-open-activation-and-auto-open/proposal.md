# Proposal: cases-open-activation-and-auto-open

## Why

When opening an existing case from `Cases` (`surfaces/cases.mjs` -> `surfaces/actions.mjs` `openCase`), `openCase` unconditionally calls `sessions.create(...)` for a brand-new blank session (`summaryBlank === true`) even when the case already has a live non-blank linked session. Because DSH keeps `summaryBlank === true` sessions in the empty `hero` phase without mounting `SessionHeaderChip`, `CaseProgressDock` (which mounts `useOneShotAutoOpen`), or `DecisionView`, opening an owned case drops the user into the blank hero page instead of activating the live session and opening the `BizSim` right-sidebar tab (`BUG-281`). Furthermore, `CaseProgressDock` lacks `useOneShotAutoOpen` and `autoOpenedSessions` is private to `ambient.mjs` rather than shared through `store.mjs`.

## 可观察断言

- 入口: 左侧主导航 `Cases` 视图中的案件卡片与「打开」按钮
- 看到: 点击已有活绑非空白会话的案件时直接激活该会话（离开空白 `hero`，工作区胶囊、顶栏 `SessionHeaderChip`、`Decision` 视图完整挂载），并一次性打开右栏 `BizSim`（`brief`）标签页；即使 `SessionHeaderChip` 未先触发，活跃 `CaseProgressDock` 同样支持基于共享 `autoOpenedSessions` 状态的一次性自动展开且对同一会话仅触发一次
- 反例: 若 `openCase` 总是重建空白会话而不复用活绑非空白会话、`CaseProgressDock` 不触发 `useOneShotAutoOpen`、或 `openCase` 不激活右栏 `BizSim`，`tests/contracts/cockpit-client.spec.mjs` 中新增回归测试 `openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open` 立即转红

## What Changes

- Share `autoOpenedSessions` state (`hasAutoOpenedSession`, `markAutoOpenedSession`, cleared in `resetStore`) in `packages/bizsim-pack/src/client/store.mjs`.
- Update `openCase` in `packages/bizsim-pack/src/client/surfaces/actions.mjs` to reuse an existing unarchived non-blank linked session when `options.sessionId` points to one (`uiWorkspace.openSession(linkedId)`), and to activate the right-sidebar `BizSim` tab (`KIND`, `{ params: { section: 'brief' } }`) via `markAutoOpenedSession` when opening a case.
- Forward `sessionId: item.row.sessionId || undefined` from `openItem` in `packages/bizsim-pack/src/client/surfaces/cases.mjs`.
- Wire `CaseProgressDock` in `packages/bizsim-pack/src/client/surfaces/ambient.mjs` to share `hasAutoOpenedSession`/`markAutoOpenedSession` and run `useOneShotAutoOpen`.
- 明确不做：不篡改只读 `view` 模式（无活绑非空白会话时仍创建 transient viewer，不覆盖原 `state.session_id`）；不修改 `vendor/dsh` `ConversationMainPanel`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `Cases` open reuses a live non-blank linked session when present, activates the `BizSim` right-sidebar tab once per session, and shares one-shot auto-open across ambient slots.

## Impact

- Owner files: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: preserves viewer-session fallback (`mode: 'view'`) whenever a linked session is missing, blank, or archived.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs` (`openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open`) and `pnpm backlog:prove-red BUG-281-cases-open-lands-on-blank-hero-without-auto-open`.

## Decomposition

- source_issue: `BUG-281-cases-open-lands-on-blank-hero-without-auto-open`
- change_count: 1
- this_change: `cases-open-activation-and-auto-open`
- carried_issues: none
- why_this_many: single open-case session activation and one-shot sidebar auto-open contract (`BUG-281`)
- not_split_because: session reuse, `openTab` activation, and shared `autoOpenedSessions` tracker enforce one cohesive user action ("Open case from Cases")
- landing_order: Wave B Change 4

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- seam: ui
- bounded question: How does opening a case from `Cases` land on an active bound session with `BizSim` opened instead of an isolated blank hero?
- adjacent contracts: transient viewer view-mode isolation (`state.session_id` preservation) and one-shot auto-open in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`
- not in scope: modifying `vendor/dsh` `ConversationMainPanel` hero gating
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- discovery entry: `_backlog/bugs/BUG-281-cases-open-lands-on-blank-hero-without-auto-open.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
