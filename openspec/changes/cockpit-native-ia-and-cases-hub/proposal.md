# Proposal: cockpit-native-ia-and-cases-hub

## Why

The BizSim pack currently registers four separate right-sidebar tabs (`Brief`, `Cases`, `Process`, `Run settings`). That overflows DSH's `MAX_DESCRIBED_ENTRIES = 4` threshold on the Start page—causing the host to strip all Start-page card descriptions—and confines multi-case portfolio comparison to a 360px right rail instead of a full-width workspace hub.

## 可观察断言

- 入口: Left-sidebar `sidebar.panellist` (`Cases` / `案件`) opens the full-width `main` Master-Detail panel; right-sidebar Start page and Composer `SettingsEntry` open the unified `BizSim` (`bizsim-cockpit`) right-sidebar tab.
- 看到: Left-sidebar `Cases` renders a Master-Detail workspace hub (new-simulation CTA, status filters, `Input` search, workspace groups, and read-only right-pane Brief preview); right-sidebar registers one `BizSim` tab with native `SegmentedTabs` (`Brief | Process | Settings`) responding to `navigation.params.section`, restoring Start-page card descriptions.
- 反例: Removing `navigation.params.section` deep-linking or registering a second right-sidebar tab breaks `tests/contracts/cockpit-client.spec.mjs` and `tests/contracts/cockpit-surface.spec.mjs`.

## What Changes

- Consolidate the four right-sidebar tabs into one unified `bizsim-cockpit` (`BizSim`) tab using `DshSegmentedTabs` (`brief` | `process` | `settings`) with `navigation.params.section` deep-linking (Composer `SettingsEntry` targets `section: 'settings'`), bringing Start-page entries within DSH's 4-card description limit without touching `sidebar.right.tab.guide`.
- Promote `Cases` from the narrow right rail to a left-sidebar `sidebar.panellist` entry + full-width `main` Master-Detail panel (`ui-schedule` layout pattern): status filter pills, `DshInput` search, workspace-grouped cards, read-only right-pane Brief preview + session actions, and a D145-compliant "New simulation" action invoking optional `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })` with safe `createNewCase` fallback.
- Synchronize `openspec/specs/cockpit/spec.md`, `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, and contract suites (`cockpit-client`, `cockpit-shell`, `cockpit-surface`, `readme-facts`).
- 明确不做：不修改 `vendor/dsh`；不替换 `sidebar.right.tab.guide`；不添加绕过 `bsim` 的状态写入或第二条 HITL 回答通道；Change 3/3 的对话流增量感知槽位与事件同步留待下一变更落地。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Consolidate right-sidebar into one `bizsim-cockpit` `SegmentedTabs` tab (`Brief | Process | Settings`), keep Start-page entry <= 4 for host descriptions, and promote `Cases` to left-sidebar `sidebar.panellist` + full-width `main` Master-Detail panel.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `tools/build/client.mjs`, `packages/bizsim-pack/src/client/README.md`, `docs/design/40-cockpit.md`, `tests/contracts/cockpit-client.spec.mjs`
- Compatibility: Preserves exported tab-body helpers (`BriefTab`, `ProcessTab`, `SettingsTab`, `CasesTab`, `briefDocument`, `processDocument`) and graceful fallback when `uiWorkspace.startSession` or `DshSegmentedTabs`/`DshInput` primitives are absent.
- Acceptance: `pnpm build:client`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm test:spec`, `dom-replay --locale zh`, `pnpm export-dist`, `pnpm verify`.

## Decomposition

- source_issue: `2026-11-26-cockpit-native-ux-elevation`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Sequential vertical slices under N <= 3 and D49 (<= 4 A+M reqs each): 1) visual foundation (archived), 2) IA consolidation (`Cases` left-sidebar Master-Detail + unified right `BizSim` `SegmentedTabs` restoring Start descriptions), 3) ambient conversation slots + commands + live sync.
- not_split_because: Promoting `Cases` to `main` and consolidating right-sidebar tabs into `bizsim-cockpit` must land atomically so Start-page entries stay <= 4 and all client/doc/contract specs remain mutually consistent.
- landing_order: `cockpit-native-visual-foundation` (1/3) -> `cockpit-native-ia-and-cases-hub` (2/3) -> `cockpit-ambient-and-live-sync` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: Can BizSim promote multi-case management into a full-width Master-Detail workspace hub and collapse 4 right-sidebar tabs into one native `SegmentedTabs` tab without violating read-only/single-writer invariants or losing minimal-host resilience?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/readme-facts.spec.mjs`
- evidence seam: `cockpit`
- not in scope: `conversation.*` / `sidebar.session.row.*` ambient slots, `/bizsim` / `/pace` commands, one-shot auto-open, `workspaceFiles.changes` subscription (Change 3/3)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md`
- discovery entry: `_backlog/issues/2026-11-26-cockpit-native-ux-elevation.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
